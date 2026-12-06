import { db } from './database';
import type { TelemetryV1 } from '../lib/telemetryValidation';
import type { RecordedRidePacket } from '../lib/rideFaults';
import { computeSessionSummaryFromSamples, finalizeSession } from './sessions';

export type QueuedRide = { id: string; user_id: string; started_at: string; ended_at: string | null };
export type QueuedPacket = { sequence: number; received_at: string; payload: string };

export function initializeCloudRideQueue() {
  db.execSync(`
    CREATE TABLE IF NOT EXISTS cloud_ride_queue (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, started_at TEXT NOT NULL,
      ended_at TEXT, synced INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS cloud_packet_queue (
      ride_id TEXT NOT NULL, sequence INTEGER NOT NULL, received_at TEXT NOT NULL,
      payload TEXT NOT NULL, PRIMARY KEY (ride_id, sequence)
    );
  `);
  // Only assign legacy records when their saved upload queue proves ownership.
  db.execSync(`UPDATE sessions SET user_id = (
    SELECT user_id FROM cloud_ride_queue q WHERE q.id = sessions.id
  ) WHERE user_id IS NULL AND EXISTS (SELECT 1 FROM cloud_ride_queue q WHERE q.id = sessions.id);`);
}

export function queueRide(ride: QueuedRide) {
  db.runSync('INSERT INTO cloud_ride_queue (id, user_id, started_at) VALUES (?, ?, ?)',
    [ride.id, ride.user_id, ride.started_at]);
}
export function queuePacket(rideId: string, sequence: number, packet: TelemetryV1, receivedAt = new Date().toISOString()) {
  db.runSync('INSERT INTO cloud_packet_queue VALUES (?, ?, ?, ?)',
    [rideId, sequence, receivedAt, JSON.stringify(packet)]);
}
export function endQueuedRide(rideId: string, endedAt: string) {
  db.runSync('UPDATE cloud_ride_queue SET ended_at = ? WHERE id = ?', [endedAt, rideId]);
}
export function pendingRides(userId: string): QueuedRide[] {
  return db.getAllSync<QueuedRide>('SELECT id, user_id, started_at, ended_at FROM cloud_ride_queue WHERE user_id = ? AND ended_at IS NOT NULL AND synced = 0 ORDER BY started_at', [userId]);
}
// A crash or logout can interrupt recording. Recover its saved packets on the
// next mount, ending at the last receipt rather than including offline time.
export function recoverInterruptedRides(userId: string) {
  db.runSync(`UPDATE cloud_ride_queue SET ended_at = COALESCE(
    (SELECT MAX(received_at) FROM cloud_packet_queue WHERE ride_id = cloud_ride_queue.id), started_at
  ) WHERE user_id = ? AND ended_at IS NULL`, [userId]);
  const interrupted = db.getAllSync<QueuedRide>(`SELECT q.id, q.user_id, q.started_at, q.ended_at
    FROM cloud_ride_queue q JOIN sessions s ON s.id = q.id
    WHERE q.user_id = ? AND q.ended_at IS NOT NULL AND s.status = 'active'`, [userId]);
  for (const ride of interrupted) {
    finalizeSession(ride.id, ride.ended_at!, computeSessionSummaryFromSamples(ride.id, ride.started_at, ride.ended_at!));
  }
}
export function queuedPackets(rideId: string, after = -1, limit = 200): QueuedPacket[] {
  return db.getAllSync<QueuedPacket>('SELECT sequence, received_at, payload FROM cloud_packet_queue WHERE ride_id = ? AND sequence > ? ORDER BY sequence LIMIT ?', [rideId, after, limit]);
}
export function markRideSynced(rideId: string) {
  db.runSync('UPDATE cloud_ride_queue SET synced = 1 WHERE id = ?', [rideId]);
}
export function localRidePackets(rideId: string): TelemetryV1[] {
  return db.getAllSync<{ payload: string }>('SELECT payload FROM cloud_packet_queue WHERE ride_id = ? ORDER BY sequence', [rideId]).map(row => JSON.parse(row.payload));
}

export function localRecordedRidePackets(rideId: string, userId: string): RecordedRidePacket[] {
  return db.getAllSync<QueuedPacket>(`SELECT p.sequence, p.received_at, p.payload
    FROM cloud_packet_queue p JOIN cloud_ride_queue r ON r.id = p.ride_id
    WHERE p.ride_id = ? AND r.user_id = ? ORDER BY p.sequence`, [rideId, userId])
    .map(row => ({ ...row, payload: JSON.parse(row.payload) }));
}

export function localCompletedRides(userId: string): QueuedRide[] {
  initializeCloudRideQueue();
  return db.getAllSync<QueuedRide>('SELECT id, user_id, started_at, ended_at FROM cloud_ride_queue WHERE user_id = ? AND ended_at IS NOT NULL ORDER BY started_at DESC LIMIT 20', [userId]);
}
