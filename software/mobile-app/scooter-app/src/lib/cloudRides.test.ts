jest.mock('./supabase', () => ({ supabase: { from: jest.fn() } }));
jest.mock('../db/cloudRideQueue', () => ({ pendingRides: jest.fn(), queuedPackets: jest.fn(), markRideSynced: jest.fn() }));
import { supabase } from './supabase';
import { pendingRides, queuedPackets, markRideSynced } from '../db/cloudRideQueue';
import { getCloudRidePackets, syncCloudRides } from './cloudRides';

const ride = { id: 'ride-1', user_id: 'user-1', started_at: '2026-10-14T12:00:00Z', ended_at: '2026-10-14T12:01:00Z' };
const sample = { sequence: 0, received_at: ride.started_at, payload: JSON.stringify({ wheel_speed_mph: 10, battery_percent: 80 }) };
let upsert: jest.Mock;
let update: jest.Mock;
beforeEach(() => {
  jest.clearAllMocks();
  upsert = jest.fn().mockResolvedValue({ error: null });
  const eq = jest.fn();
  eq.mockReturnValueOnce({ eq }).mockReturnValue({ select: () => ({ single: async () => ({ data: { id: ride.id }, error: null }) }) });
  update = jest.fn(() => ({ eq }));
  jest.mocked(supabase.from).mockReturnValue({ upsert, update } as any);
  jest.mocked(pendingRides).mockReturnValue([ride]);
  jest.mocked(queuedPackets).mockReturnValueOnce([sample]).mockReturnValue([]);
});
test('uploads idempotent batches before marking a ride complete', async () => {
  await syncCloudRides('user-1');
  expect(pendingRides).toHaveBeenCalledWith('user-1');
  expect(upsert).toHaveBeenNthCalledWith(2, [{ ride_id: ride.id, user_id: 'user-1', sequence: 0, received_at: sample.received_at, payload: JSON.parse(sample.payload) }], { onConflict: 'ride_id,sequence' });
  expect(queuedPackets).toHaveBeenLastCalledWith(ride.id, 0);
  expect(update).toHaveBeenCalledWith({ upload_complete: true });
  expect(markRideSynced).toHaveBeenCalledWith(ride.id);
});
test('failed packet uploads stay queued and are not published as complete', async () => {
  upsert.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: new Error('offline') });
  await expect(syncCloudRides('user-1')).rejects.toThrow('offline');
  expect(update).not.toHaveBeenCalled();
  expect(markRideSynced).not.toHaveBeenCalled();
});

test('a session change stops upload before packets and leaves the ride queued', async () => {
  const current = jest.fn().mockReturnValueOnce(true).mockReturnValue(false);
  await syncCloudRides('user-1', current);
  expect(upsert).toHaveBeenCalledTimes(1);
  expect(update).not.toHaveBeenCalled();
  expect(markRideSynced).not.toHaveBeenCalled();
});

test('a denied or missing completion response is never marked synced locally', async () => {
  const eq = jest.fn();
  eq.mockReturnValueOnce({ eq }).mockReturnValue({ select: () => ({ single: async () => ({ data: null, error: null }) }) });
  update.mockReturnValue({ eq });
  await expect(syncCloudRides('user-1')).rejects.toThrow('did not confirm');
  expect(markRideSynced).not.toHaveBeenCalled();
});

test('defends against an incorrectly scoped local queue', async () => {
  await expect(syncCloudRides('another-user')).rejects.toThrow('another account');
  expect(upsert).not.toHaveBeenCalled();
});

function mockPacketPages(pages: Array<{ data?: any[]; error?: Error }>) {
  const calls: any[] = [];
  jest.mocked(supabase.from).mockImplementation(() => {
    const query: any = {};
    for (const name of ['select', 'eq', 'gt', 'order', 'limit', 'abortSignal']) query[name] = jest.fn(() => query);
    query.then = (resolve: any, reject: any) => Promise.resolve(pages.shift() ?? { data: [], error: null }).then(resolve, reject);
    calls.push(query);
    return query;
  });
  return calls;
}

test('fault history reads every page in receipt sequence and scopes each request to owner and ride', async () => {
  const rows = Array.from({ length: 1003 }, (_, sequence) => ({ sequence, received_at: ride.started_at,
    payload: { motor_fault_code: sequence === 1002 ? 14 : 0 } }));
  const calls = mockPacketPages([{ data: rows.slice(0, 500) }, { data: rows.slice(500, 1000) }, { data: rows.slice(1000) }, { data: [] }]);
  const actual = await getCloudRidePackets('ride-1', 'user-1');
  expect(actual).toEqual(rows);
  expect(calls).toHaveLength(4);
  for (const query of calls) {
    expect(query.eq).toHaveBeenCalledWith('ride_id', 'ride-1');
    expect(query.eq).toHaveBeenCalledWith('user_id', 'user-1');
    expect(query.order).toHaveBeenCalledWith('sequence', { ascending: true });
  }
  expect(calls[2].gt).toHaveBeenCalledWith('sequence', 999);
});

test('a short server-capped page does not hide later faults', async () => {
  mockPacketPages([{ data: [{ sequence: 0, received_at: ride.started_at, payload: {} }] },
    { data: [{ sequence: 1, received_at: ride.started_at, payload: { motor_fault_code: 14 } }] }, { data: [] }]);
  expect(await getCloudRidePackets('ride-1', 'user-1')).toHaveLength(2);
});

test('cloud fault retrieval reports failure and aborts cancelled requests instead of treating them as no faults', async () => {
  mockPacketPages([{ error: new Error('offline') }]);
  await expect(getCloudRidePackets('ride-1', 'user-1')).rejects.toThrow('offline');
  const controller = new AbortController(); controller.abort();
  jest.mocked(supabase.from).mockClear();
  await expect(getCloudRidePackets('ride-1', 'user-1', controller.signal)).rejects.toThrow('cancelled');
  expect(supabase.from).not.toHaveBeenCalled();
});
