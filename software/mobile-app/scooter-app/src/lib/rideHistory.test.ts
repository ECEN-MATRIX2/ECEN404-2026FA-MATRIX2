import { mergeRideHistory } from './rideHistory';
import { summarizeRide } from './rideSummary';
import type { CompletedSessionLog } from '../db/sessions';

const ride = (id: string, at: string, count: number) => ({ ...summarizeRide([]), id, started_at: at, ended_at: at, packet_count: count });
const legacy = { id: 'legacy', start_time: '2026-10-01T12:00:00Z', end_time: '2026-10-01T13:00:00Z',
  sample_count: 120, avg_speed_kph: 16.0934, max_speed_kph: 24.1401 } as CompletedSessionLog;

test('local, cloud and session copies of a ride produce one history entry with local samples', () => {
  const history = mergeRideHistory([ride('one', legacy.start_time, 300)], [ride('one', legacy.start_time, 250)], [{ ...legacy, id: 'one' }]);
  expect(history).toHaveLength(1);
  expect(history[0]).toMatchObject({ id: 'one', packet_count: 300, label: 'Ride #001' });
});

test('older sessions without upload records remain visible alongside newer cloud rides', () => {
  const history = mergeRideHistory([], [ride('cloud', '2026-11-12T12:00:00Z', 500)], [legacy]);
  expect(history.map(item => item.id)).toEqual(['cloud', 'legacy']);
  expect(history[1]).toMatchObject({ packet_count: 120, avg_speed_mph: 10, start_battery_percent: null });
  expect(history[1].max_speed_mph).toBeCloseTo(15);
});
