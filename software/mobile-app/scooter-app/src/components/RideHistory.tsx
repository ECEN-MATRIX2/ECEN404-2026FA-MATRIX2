import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRideSession } from '../context/RideSessionContext';
import { useAuth } from '../providers/AuthProvider';
import { GUEST_RIDE_OWNER } from '../lib/authMode';
import { getCloudRidePackets, getCloudRideSummaries, type CloudRideSummary } from '../lib/cloudRides';
import { localCompletedRides, localRecordedRidePackets, localRidePackets } from '../db/cloudRideQueue';
import { getAllSessionSamples, getCompletedSessionLogs, type SessionSampleLog, type CompletedSessionLog } from '../db/sessions';
import { formatRideDuration, rideEndpoints, summarizeRide } from '../lib/rideSummary';
import { mergeRideHistory } from '../lib/rideHistory';
import { dashboardTheme as c } from '../styles/theme';
import RideFaultTimeline from './RideFaultTimeline';
import { buildRideFaultTimeline, type RecordedRidePacket } from '../lib/rideFaults';

const format = (value: number | null | undefined, digits = 1) => value == null ? '—' : value.toFixed(digits);
const locationLabel = (location?: { lat: number; lng: number } | null) =>
  location ? `${location.lat.toFixed(5)}, ${location.lng.toFixed(5)}` : 'Unavailable';
type Ride = ReturnType<typeof mergeRideHistory>[number];

export default function RideHistory() {
  const { session } = useAuth();
  const ownerId = session?.user.id ?? GUEST_RIDE_OWNER;
  const { lastCompletedRide, syncStatus, retrySync } = useRideSession();
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const [refresh, setRefresh] = useState(0);
  const [local, setLocal] = useState<CloudRideSummary[]>([]);
  const [sessions, setSessions] = useState<CompletedSessionLog[]>([]);
  const [cloud, setCloud] = useState<CloudRideSummary[]>([]);
  const [error, setError] = useState('');
  const [localError, setLocalError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState<Ride | null>(null);
  const [samples, setSamples] = useState<SessionSampleLog[]>([]);
  const [view, setView] = useState<'Overview' | 'Faults' | 'Samples'>('Overview');
  const [sampleError, setSampleError] = useState('');
  const [records, setRecords] = useState<RecordedRidePacket[]>([]);
  const [faultError, setFaultError] = useState('');
  const [faultLoading, setFaultLoading] = useState(false);
  const expectedRecordCount = Math.max(selected?.packet_count ?? 0, cloud.find(ride => ride.id === selected?.id)?.packet_count ?? 0);
  const faultTimeline = useMemo(() => buildRideFaultTimeline(records), [records]);

  useEffect(() => {
    setRecords([]); setFaultError(''); setFaultLoading(false);
    if (!selected) return;
    const controller = new AbortController();
    let active = true;
    let saved: RecordedRidePacket[] = [];
    try { saved = localRecordedRidePackets(selected.id, ownerId); setRecords(saved); }
    catch { setFaultError('Local fault records could not be loaded.'); }
    if (saved.length >= expectedRecordCount && saved.length > 0) return;
    if (!session) return;
    setFaultLoading(true);
    void getCloudRidePackets(selected.id, ownerId, controller.signal).then(remote => {
      if (!active) return;
      const merged = new Map(remote.map(row => [row.sequence, row]));
      for (const row of saved) merged.set(row.sequence, row);
      setRecords([...merged.values()].sort((a, b) => a.sequence - b.sequence));
      setFaultError('');
    }).catch(() => { if (active) setFaultError('Cloud fault records are unavailable. Showing any saved local feedback.'); })
      .finally(() => { if (active) setFaultLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [selected?.id, ownerId, expectedRecordCount]);

  useEffect(() => { setSelected(null); setSamples([]); setCloud([]); }, [ownerId]);
  useFocusEffect(useCallback(() => {
    try {
      setSessions(getCompletedSessionLogs(ownerId, 100));
      setLocal(localCompletedRides(ownerId).map(ride => {
        const packets = localRidePackets(ride.id);
        return { ...ride, ...summarizeRide(packets), ...rideEndpoints(packets) };
      }));
      setLocalError('');
    } catch { setLocal([]); setSessions([]); setLocalError('Saved rides could not be loaded. Please try refreshing.'); }
  }, [ownerId, lastCompletedRide, syncStatus, refresh]));
  useEffect(() => {
    if (!focused || !session) return;
    let active = true;
    void getCloudRideSummaries().then(rows => {
      if (active) { setCloud(rows); setError(''); }
    }).catch(() => { if (active) setError('Cloud history is unavailable. Rides saved on this phone are still shown.'); });
    return () => { active = false; };
  }, [ownerId, focused, syncStatus, refresh]);

  const rides = mergeRideHistory(local, cloud, sessions);
  const localIds = new Set([...local.map(ride => ride.id), ...sessions.map(ride => ride.id)]);
  const selectedSession = sessions.find(ride => ride.id === selected?.id);
  function open(ride: Ride) {
    setRecords([]); setFaultError(''); setFaultLoading(true);
    setSelected(ride);
    setView('Overview');
    setSampleError('');
    try { setSamples(getAllSessionSamples(ride.id, ownerId)); }
    catch { setSamples([]); setSampleError('Recorded samples could not be loaded.'); }
  }
  async function refreshHistory() {
    if (refreshing) return;
    setRefreshing(true);
    try { await retrySync(); }
    finally { setRefresh(value => value + 1); setRefreshing(false); }
  }
  return <View style={s.card}>
    <View style={s.row}>
      <View style={s.icon}><Icon name="history" size={22} color={c.accent} /></View>
      <View style={s.grow}><Text style={s.title}>Ride history</Text><Text style={s.caption}>{rides.length} saved {rides.length === 1 ? 'ride' : 'rides'} · All recordings in one place</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Refresh ride history" disabled={refreshing}
        onPress={() => void refreshHistory()} style={s.refresh}><Icon name="refresh" size={20} color={c.accent} /></Pressable>
    </View>
    {!!syncStatus && <Text style={s.caption}>{syncStatus}</Text>}
    {!!localError && <Text accessibilityRole="alert" style={s.caption}>{localError}</Text>}
    {!!error && <Text style={s.caption}>{error}</Text>}
    {!rides.length && <View style={s.empty}>
      <Icon name="map-marker-path" size={30} color={c.muted} />
      <Text style={s.emptyTitle}>Your next ride starts here</Text>
      <Text style={[s.caption, { textAlign: 'center' }]}>Completed rides appear here with their stats and recorded samples.</Text>
    </View>}
    {rides.map(ride => <Pressable key={ride.id} accessibilityRole="button"
      accessibilityLabel={`${ride.label}, ${new Date(ride.started_at).toLocaleDateString()}, view details`}
      onPress={() => open(ride)} style={({ pressed }) => [s.ride, pressed && { opacity: 0.7 }]}>
      <View style={s.row}>
        <View style={s.grow}><Text style={s.rideTitle}>{ride.label}</Text><Text style={s.caption}>{new Date(ride.started_at).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</Text></View>
        <Icon name="chevron-right" size={22} color={c.accent} />
      </View>
      <View style={s.row}><Text style={s.pill}>{localIds.has(ride.id) ? 'On this phone' : 'Cloud'}</Text>
        <Text style={s.caption}>{formatRideDuration(ride.started_at, ride.ended_at)} · {ride.packet_count} samples</Text>
      </View>
    </Pressable>)}
    <Modal visible={selected !== null} transparent animationType="fade" onRequestClose={() => setSelected(null)}>
      <View style={[s.backdrop, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
        {selected && <View accessibilityViewIsModal style={s.modal}>
          <View style={s.row}>
            <View style={s.grow}><Text accessibilityRole="header" style={s.modalTitle}>{selected.label}</Text><Text style={s.caption}>{view === 'Samples' ? 'Recorded samples' : view === 'Faults' ? 'Recorded faults' : 'Ride details'}</Text></View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close ride details" onPress={() => setSelected(null)} style={s.refresh}><Icon name="close" size={22} color={c.accent} /></Pressable>
          </View>
          <View style={s.tabs}>
            {(['Overview', 'Faults', 'Samples'] as const).map(label => <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: view === label }}
              onPress={() => setView(label)} style={[s.tab, view === label && s.activeTab]}>
              <Text style={{ color: view === label ? '#FFFFFF' : c.accent, fontWeight: '600' }}>{label}</Text>
            </Pressable>)}
          </View>
          {view === 'Faults' ? <RideFaultTimeline records={records} startedAt={selected.started_at} expectedCount={expectedRecordCount} loading={faultLoading} error={faultError} /> : view === 'Samples' ? <FlatList data={samples} keyExtractor={sample => String(sample.id)} initialNumToRender={12}
            style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 10, paddingBottom: 8 }}
            ListEmptyComponent={<Text style={s.caption}>{sampleError || 'Detailed samples are available on the phone that recorded this ride.'}</Text>}
            renderItem={({ item: sample, index }) => <View style={s.sample}>
              <Text style={s.rideTitle}>Sample {index + 1}</Text>
              <Text style={s.caption}>Speed {format(sample.wheel_speed_mph ?? (sample.wheel_speed_kph == null ? null : sample.wheel_speed_kph / 1.60934))} mph · Motor {format(sample.pack_voltage_v, 2)} V</Text>
              <Text style={s.caption}>Current {format(sample.pack_current_a, 2)} A · Temperature {format(sample.board_temp_f ?? (sample.board_temp_c == null ? null : sample.board_temp_c * 9 / 5 + 32))} °F</Text>
              <Text style={s.caption}>GPS {sample.gnss_fix ? 'Fix' : 'No fix'} · {format(sample.lat, 6)}, {format(sample.lng, 6)}</Text>
              <Text style={s.caption}>Brake {sample.brake_active == null ? 'Unknown' : sample.brake_active ? 'On' : 'Off'} · Mode {sample.charging_state ?? 'Unknown'}</Text>
              <Text style={s.caption}>Satellites {format(sample.sats, 0)} · HDOP {format(sample.hdop, 2)} · Altitude {format(sample.alt_m)} m</Text>
              <Text style={s.caption}>GNSS speed {format(sample.gnss_speed_kph == null ? null : sample.gnss_speed_kph / 1.60934)} mph</Text>
              <Text style={s.caption}>{sample.date} {sample.time_utc} UTC · Device time {sample.ts_ms} ms</Text>
            </View>} /> : <ScrollView contentContainerStyle={{ gap: 16, paddingBottom: 8 }}>
              <Text style={s.caption}>{new Date(selected.started_at).toLocaleString()}</Text>
              <View style={s.sample}><Text style={s.eyebrow}>DURATION</Text><Text style={s.modalTitle}>{formatRideDuration(selected.started_at, selected.ended_at)}</Text></View>
              <Pressable accessibilityRole="button" accessibilityLabel="View ride fault timeline" onPress={() => setView('Faults')} style={s.sample}>
                <View style={s.row}><Icon name="alert-circle-outline" size={20} color={c.accent} /><Text style={[s.rideTitle, s.grow]}>Faults encountered</Text><Icon name="chevron-right" size={20} color={c.accent} /></View>
                <Text style={s.caption}>{faultLoading ? 'Loading fault records…' : faultTimeline.hasFaultData ? `${faultTimeline.faultCount} fault reports · View timeline` : 'View available fault feedback'}</Text>
              </Pressable>
              {selectedSession && <View style={s.sample}>
                <Text style={s.rideTitle}>Ride measurements</Text>
                <Text style={s.caption}>Distance {format(selectedSession.total_distance_km == null ? null : selectedSession.total_distance_km / 1.60934, 2)} mi</Text>
                <Text style={s.caption}>Lowest motor voltage {format(selectedSession.min_voltage_v, 2)} V · Peak temperature {format(selectedSession.max_temp_c == null ? null : selectedSession.max_temp_c * 9 / 5 + 32)} °F</Text>
              </View>}
              <Text style={s.rideTitle}>Speed</Text>
              <View style={s.statRow}>{[
                ['Average', selected.avg_speed_mph], ['Minimum', selected.min_speed_mph], ['Maximum', selected.max_speed_mph],
              ].map(([label, number]) => <View key={String(label)} style={s.grow}><Text style={s.caption}>{label}</Text><Text style={s.stat}>{format(number as number | null)}<Text style={s.caption}> mph</Text></Text></View>)}</View>
              <Text style={s.rideTitle}>Battery</Text>
              <Text style={s.caption}>Start {format(selected.start_battery_percent)}% · End {format(selected.end_battery_percent)}%</Text>
              <Text style={s.caption}>Average {format(selected.avg_battery_percent)}% · Range {format(selected.min_battery_percent)}–{format(selected.max_battery_percent)}%</Text>
              <View style={s.sample}><Text style={s.rideTitle}>Route endpoints</Text><Text style={s.caption}>Start: {locationLabel(selected.start_location)}</Text><Text style={s.caption}>End: {locationLabel(selected.end_location)}</Text></View>
              <Text style={s.caption}>{selected.packet_count} recorded samples. Average speed includes stops.{selected.battery_is_estimated ? ' Battery includes simulated estimates.' : ''}</Text>
            </ScrollView>}
        </View>}
      </View>
    </Modal>
  </View>;
}

const s = StyleSheet.create({
  card: { padding: 18, borderRadius: 22, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }, grow: { flex: 1 },
  icon: { width: 42, height: 42, borderRadius: 14, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' },
  title: { color: c.text, fontSize: 16, fontWeight: '700' }, caption: { color: c.muted, fontSize: 12, lineHeight: 19 },
  refresh: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 24 }, emptyTitle: { color: c.text, fontSize: 15, fontWeight: '600' },
  ride: { borderTopWidth: 1, borderTopColor: c.border, paddingTop: 14, gap: 10 }, rideTitle: { color: c.text, fontSize: 14, fontWeight: '600' },
  pill: { color: c.accent, backgroundColor: c.raised, fontSize: 10, fontWeight: '600', borderRadius: 9, paddingHorizontal: 8, paddingVertical: 4 },
  backdrop: { flex: 1, backgroundColor: 'rgba(20,6,10,0.5)', justifyContent: 'center', paddingHorizontal: 20 },
  modal: { backgroundColor: c.surface, borderRadius: 24, padding: 20, maxHeight: '100%', gap: 16 },
  modalTitle: { color: c.text, fontSize: 22, fontWeight: '700' }, tabs: { flexDirection: 'row', backgroundColor: c.raised, padding: 4, borderRadius: 14, gap: 4 },
  tab: { flex: 1, minHeight: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }, activeTab: { backgroundColor: c.accent },
  sample: { padding: 14, backgroundColor: c.bg, borderRadius: 14, gap: 7 },
  eyebrow: { color: c.muted, fontSize: 9, fontWeight: '700', letterSpacing: 1.2 },
  statRow: { flexDirection: 'row', gap: 8 }, stat: { color: c.text, fontSize: 20, fontWeight: '600', marginTop: 5 },
});
