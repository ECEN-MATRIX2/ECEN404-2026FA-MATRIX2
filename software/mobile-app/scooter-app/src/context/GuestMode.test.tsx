import { act } from 'react';
import { AuthProvider, useAuth } from '../providers/AuthProvider';
import { RideSessionProvider, useRideSession } from './RideSessionContext';
import { supabase } from '../lib/supabase';
import { queueRide, queuePacket, endQueuedRide, recoverInterruptedRides } from '../db/cloudRideQueue';
import { syncCloudRides } from '../lib/cloudRides';
import { motorV43 } from '../comms/__fixtures__/motorV43';
import { GUEST_RIDE_OWNER } from '../lib/authMode';

const { create } = require('react-test-renderer');
jest.mock('../lib/authMode', () => ({ AUTHENTICATION_ENABLED: false, GUEST_RIDE_OWNER: 'local-guest' }));
jest.mock('../lib/supabase', () => ({ supabase: { auth: { getSession: jest.fn(), onAuthStateChange: jest.fn() } } }));
jest.mock('../lib/auth', () => ({ ensureProfileForCurrentUser: jest.fn(), handlePasswordRecoveryUrl: jest.fn(), handleEmailConfirmationUrl: jest.fn() }));
jest.mock('../db/sessions', () => ({ createSession: jest.fn(), insertSessionSample: jest.fn(), finalizeSession: jest.fn(), computeSessionSummaryFromSamples: jest.fn() }));
jest.mock('../db/database', () => ({ db: { withTransactionSync: (fn: () => void) => fn() } }));
jest.mock('../db/cloudRideQueue', () => ({ initializeCloudRideQueue: jest.fn(), recoverInterruptedRides: jest.fn(), queueRide: jest.fn(), queuePacket: jest.fn(), endQueuedRide: jest.fn(), localRidePackets: () => [] }));
jest.mock('../lib/cloudRides', () => ({ syncCloudRides: jest.fn() }));

test('guest mode skips auth restoration and records rides locally without uploading', async () => {
  let auth!: ReturnType<typeof useAuth>;
  let ride!: ReturnType<typeof useRideSession>;
  function Probe() {
    auth = useAuth();
    ride = useRideSession();
    return null;
  }
  let screen: ReturnType<typeof create>;
  act(() => { screen = create(<AuthProvider><RideSessionProvider><Probe /></RideSessionProvider></AuthProvider>); });
  try {
    expect(auth.session).toBeNull();
    expect(auth.loading).toBe(false);
    expect(supabase.auth.getSession).not.toHaveBeenCalled();
    expect(supabase.auth.onAuthStateChange).not.toHaveBeenCalled();
    expect(recoverInterruptedRides).toHaveBeenCalledWith(GUEST_RIDE_OWNER);
    act(() => ride.startRide());
    expect(ride.isRideActive).toBe(true);
    expect(queueRide).toHaveBeenCalledWith(expect.objectContaining({ user_id: GUEST_RIDE_OWNER }));
    act(() => ride.captureTelemetryForRide(motorV43));
    expect(queuePacket).toHaveBeenCalled();
    act(() => ride.stopRide());
    expect(endQueuedRide).toHaveBeenCalled();
    expect(ride.lastCompletedRide?.packetCount).toBe(1);
    await act(async () => { await ride.retrySync(); });
    expect(syncCloudRides).not.toHaveBeenCalled();
  } finally {
    act(() => screen.unmount());
  }
});
