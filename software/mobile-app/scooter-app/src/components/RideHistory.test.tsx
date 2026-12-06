import { act } from 'react';
import { Text } from 'react-native';
import RideHistory from './RideHistory';
import { useAuth } from '../providers/AuthProvider';
import { useRideSession } from '../context/RideSessionContext';
import { localCompletedRides, localRecordedRidePackets, localRidePackets } from '../db/cloudRideQueue';
import { getAllSessionSamples, getCompletedSessionLogs } from '../db/sessions';
import { getCloudRidePackets, getCloudRideSummaries } from '../lib/cloudRides';
import { motorV43 } from '../comms/__fixtures__/motorV43';
import { summarizeRide } from '../lib/rideSummary';
const { create } = require('react-test-renderer');

jest.mock('../providers/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('../context/RideSessionContext', () => ({ useRideSession: jest.fn() }));
jest.mock('../db/cloudRideQueue', () => ({ localCompletedRides: jest.fn(), localRecordedRidePackets: jest.fn(), localRidePackets: jest.fn() }));
jest.mock('../db/sessions', () => ({ getAllSessionSamples: jest.fn(), getCompletedSessionLogs: jest.fn() }));
jest.mock('../lib/cloudRides', () => ({ getCloudRidePackets: jest.fn(), getCloudRideSummaries: jest.fn() }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true,
  useFocusEffect: (callback: any) => require('react').useEffect(callback, [callback]),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));

const start = '2026-11-12T20:00:00.000Z';
const rows = [{ sequence: 0, received_at: start, payload: { ...motorV43, motor_fault_code: 14 } },
  { sequence: 1, received_at: '2026-11-12T20:00:01.000Z', payload: { ...motorV43, ts_ms: 11000 } }];
const ride = { id: 'ride-a', user_id: 'alice', started_at: start, ended_at: '2026-11-12T20:01:00.000Z' };
let screen: ReturnType<typeof create>;
function renderedText() {
  return screen.root.findAllByType(Text).flatMap((node: any) => [node.props.children].flat(Infinity))
    .filter((value: any) => typeof value === 'string' || typeof value === 'number').join(' ');
}
beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(useAuth).mockReturnValue({ session: { user: { id: 'alice' } } } as any);
  jest.mocked(useRideSession).mockReturnValue({ lastCompletedRide: null, syncStatus: '', retrySync: jest.fn().mockResolvedValue(undefined) } as any);
  jest.mocked(localCompletedRides).mockReturnValue([ride]);
  jest.mocked(localRidePackets).mockReturnValue(rows.map(row => row.payload));
  jest.mocked(localRecordedRidePackets).mockReturnValue(rows);
  jest.mocked(getCompletedSessionLogs).mockReturnValue([]);
  jest.mocked(getAllSessionSamples).mockReturnValue([]);
  jest.mocked(getCloudRideSummaries).mockResolvedValue([]);
  jest.mocked(getCloudRidePackets).mockResolvedValue(rows);
});
afterEach(() => { act(() => screen?.unmount()); });
async function openFaults() {
  await act(async () => { screen = create(<RideHistory />); });
  const button = screen.root.findAll((node: any) => node.props.accessibilityLabel?.startsWith('Ride #'))[0];
  await act(async () => { button.props.onPress(); });
  const faults = screen.root.findAll((node: any) => node.props.accessibilityLabel === 'View ride fault timeline')[0];
  await act(async () => { faults.props.onPress(); });
}

test('saved ride details expose named, timestamped faults and clears using owner-scoped raw packets', async () => {
  await openFaults();
  const rendered = renderedText();
  expect(rendered).toContain('Motor fault 14');
  expect(rendered).toContain('Gate-driver configuration');
  expect(rendered).toContain('Motor fault 14 cleared');
  expect(rendered).toContain('00:00:01 into ride');
  expect(localRecordedRidePackets).toHaveBeenCalledWith('ride-a', 'alice');
  expect(getCloudRidePackets).not.toHaveBeenCalled();
});

test('cloud-only rides load the same fault timeline', async () => {
  jest.mocked(localCompletedRides).mockReturnValue([]);
  jest.mocked(localRecordedRidePackets).mockReturnValue([]);
  jest.mocked(getCloudRideSummaries).mockResolvedValue([{ ...ride, ...summarizeRide(rows.map(row => row.payload)) }]);
  await openFaults();
  expect(getCloudRidePackets).toHaveBeenCalledWith('ride-a', 'alice', expect.anything());
  expect(renderedText()).toContain('Motor fault 14 cleared');
});

test('a cloud error is not displayed as a clean ride', async () => {
  jest.mocked(localRecordedRidePackets).mockReturnValue([]);
  jest.mocked(getCloudRidePackets).mockRejectedValue(new Error('offline'));
  await openFaults();
  const rendered = renderedText();
  expect(rendered).toContain('Fault history could not be loaded');
  expect(rendered).not.toContain('No faults reported in the available readings');
});

test('closing details cancels a pending cloud history and ignores its late response', async () => {
  jest.mocked(localRecordedRidePackets).mockReturnValue([]);
  let resolve!: (value: typeof rows) => void;
  jest.mocked(getCloudRidePackets).mockReturnValue(new Promise(done => { resolve = done; }));
  await openFaults();
  const signal = jest.mocked(getCloudRidePackets).mock.calls[0][2]!;
  const close = screen.root.findAll((node: any) => node.props.accessibilityLabel === 'Close ride details')[0];
  await act(async () => { close.props.onPress(); });
  expect(signal.aborted).toBe(true);
  await act(async () => { resolve(rows); });
  expect(renderedText()).not.toContain('Motor fault 14');
});
