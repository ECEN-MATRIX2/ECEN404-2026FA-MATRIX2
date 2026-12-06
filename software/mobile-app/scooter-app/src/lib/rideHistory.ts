import type { CloudRideSummary } from './cloudRides';
import type { CompletedSessionLog } from '../db/sessions';
import { summarizeRide } from './rideSummary';

// Recording IDs join local sessions and cloud history. Keep older sessions
// that predate the upload queue without showing the same ride twice.
export function mergeRideHistory(local: CloudRideSummary[], cloud: CloudRideSummary[], sessions: CompletedSessionLog[]) {
  const rides = new Map<string, CloudRideSummary>();
  for (const ride of cloud) rides.set(ride.id, ride);
  for (const entry of sessions) {
    if (!rides.has(entry.id)) rides.set(entry.id, {
      ...summarizeRide([]), id: entry.id, started_at: entry.start_time, ended_at: entry.end_time,
      packet_count: entry.sample_count,
      avg_speed_mph: entry.avg_speed_kph === null ? null : entry.avg_speed_kph / 1.60934,
      max_speed_mph: entry.max_speed_kph === null ? null : entry.max_speed_kph / 1.60934,
    });
  }
  for (const ride of local) rides.set(ride.id, ride);
  return [...rides.values()].sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at))
    .map((ride, index) => ({ ...ride, label: `Ride #${String(index + 1).padStart(3, '0')}` })).reverse();
}
