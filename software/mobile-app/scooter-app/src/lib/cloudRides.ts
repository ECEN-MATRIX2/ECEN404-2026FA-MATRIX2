import { supabase } from './supabase';
import { pendingRides, queuedPackets, markRideSynced } from '../db/cloudRideQueue';
import type { RideStatistics } from './rideSummary';
import type { RecordedRidePacket } from './rideFaults';

export type CloudRideSummary = RideStatistics & { id: string; started_at: string; ended_at: string | null; start_location?: { lat: number; lng: number } | null; end_location?: { lat: number; lng: number } | null };

export async function syncCloudRides(userId: string, isCurrentOwner: () => boolean = () => true) {
  for (const ride of pendingRides(userId)) {
    if (!isCurrentOwner()) return;
    if (ride.user_id !== userId) throw new Error('The queued ride belongs to another account.');
    const { error } = await supabase.from('telemetry_rides').upsert(ride, { onConflict: 'id' });
    if (error) throw error;
    let after = -1;
    while (true) {
      if (!isCurrentOwner()) return;
      const batch = queuedPackets(ride.id, after);
      if (!batch.length) break;
      const { error: packetError } = await supabase.from('telemetry_packets').upsert(batch.map(packet => ({
        ride_id: ride.id,
        user_id: userId,
        sequence: packet.sequence,
        received_at: packet.received_at,
        payload: JSON.parse(packet.payload),
      })), { onConflict: 'ride_id,sequence' });
      if (packetError) throw packetError;
      after = batch[batch.length - 1].sequence;
    }
    if (!isCurrentOwner()) return;
    const { data: completed, error: completeError } = await supabase.from('telemetry_rides').update({ upload_complete: true }).eq('id', ride.id).eq('user_id', userId).select('id').single();
    if (completeError) throw completeError;
    if (completed?.id !== ride.id) throw new Error('The cloud did not confirm this ride upload.');
    if (!isCurrentOwner()) return;
    markRideSynced(ride.id);
  }
}

export async function getCloudRideSummaries(): Promise<CloudRideSummary[]> {
  const { data, error } = await supabase.from('telemetry_ride_summaries').select('*').order('started_at', { ascending: false }).limit(20);
  if (error) throw error;
  return data ?? [];
}

// Read the whole recording, beyond PostgREST's per-request row limit. Both
// account and recording ID are scoped explicitly in addition to server RLS.
export async function getCloudRidePackets(rideId: string, userId: string, signal?: AbortSignal): Promise<RecordedRidePacket[]> {
  const packets: RecordedRidePacket[] = [];
  const pageSize = 500;
  let after = -1;
  while (true) {
    if (signal?.aborted) throw new Error('Ride details request cancelled');
    let query = supabase.from('telemetry_packets').select('sequence,received_at,payload')
      .eq('ride_id', rideId).eq('user_id', userId).gt('sequence', after)
      .order('sequence', { ascending: true }).limit(pageSize);
    if (signal) query = query.abortSignal(signal);
    const { data, error } = await query;
    if (error) throw error;
    const page = (data ?? []) as RecordedRidePacket[];
    if (!page.length) return packets;
    for (const row of page) {
      if (!Number.isSafeInteger(row.sequence) || row.sequence <= after || !row.payload || typeof row.payload !== 'object') throw new Error('Invalid recorded ride packet');
      after = row.sequence;
      packets.push(row);
    }
    // Continue until empty, even if the server's configured row cap is below
    // our requested page size. Short pages must not truncate a fault history.
  }
}
