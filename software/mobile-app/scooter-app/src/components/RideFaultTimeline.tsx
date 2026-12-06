import { useMemo } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import { buildRideFaultTimeline, type RecordedRidePacket, type RideFaultEvent } from '../lib/rideFaults';
import { formatRideDuration } from '../lib/rideSummary';
import { dashboardTheme as c } from '../styles/theme';

export default function RideFaultTimeline({ records, startedAt, loading, error, expectedCount }: {
  records: RecordedRidePacket[]; startedAt: string; loading: boolean; error: string; expectedCount: number;
}) {
  const timeline = useMemo(() => buildRideFaultTimeline(records), [records]);
  const incomplete = timeline.incomplete || records.length < expectedCount;
  function eventTime(event: RideFaultEvent) {
    if (!event.at) return 'Time not recorded';
    const offset = Date.parse(event.at) - Date.parse(startedAt);
    return `${event.estimated ? 'About ' : ''}${new Date(event.at).toLocaleString()}${Number.isFinite(offset) && offset >= 0 ? ` · ${formatRideDuration(startedAt, event.at)} into ride` : ''}`;
  }
  return <FlatList data={timeline.events} keyExtractor={event => event.id} initialNumToRender={15}
    style={{ flexGrow: 0 }} contentContainerStyle={s.list}
    ListHeaderComponent={<View style={s.header}>
      <Text style={s.title}>Fault timeline</Text>
      <Text style={s.caption}>{loading ? 'Loading recorded fault data…' : !timeline.hasFaultData ? 'No usable fault records' : `${timeline.faultCount} fault ${timeline.faultCount === 1 ? 'report' : 'reports'}`}</Text>
      <Text style={s.caption}>Times show when your phone received fault feedback. Controller-history times marked “About” are estimated from recorded uptime.</Text>
      {!!error && <Text accessibilityRole="alert" style={s.caption}>{error}</Text>}
      {!loading && incomplete && <Text style={s.caption}>Some fault feedback is missing. Gaps do not confirm that a fault cleared.</Text>}
      {timeline.activeAtEnd.length > 0 && <View style={s.note}><Text style={s.title}>Still reported at the last available reading</Text><Text style={s.caption}>{timeline.activeAtEnd.join(' · ')}</Text></View>}
    </View>}
    ListEmptyComponent={!loading ? <View style={s.event}>
      <Text style={s.title}>{error && !records.length ? 'Fault history could not be loaded' : timeline.hasFaultData ? 'No faults reported in the available readings' : 'Fault data is unavailable for this ride'}</Text>
      {!timeline.hasFaultData && !error && <Text style={s.caption}>This recording does not contain usable fault telemetry.</Text>}
    </View> : null}
    renderItem={({ item }) => <View style={s.event}>
      <View style={s.row}><Icon name={item.kind === 'cleared' ? 'check-circle-outline' : item.kind === 'gap' ? 'connection' : 'alert-circle-outline'} size={20} color={item.kind === 'gap' ? c.muted : c.accent} /><Text style={[s.title, { flex: 1 }]}>{item.title}</Text></View>
      <Text style={s.time}>{eventTime(item)}</Text><Text style={s.caption}>{item.detail}</Text>
    </View>}
  />;
}

const s = StyleSheet.create({
  list: { gap: 12, paddingBottom: 12 }, header: { gap: 9, marginBottom: 3 },
  title: { color: c.text, fontSize: 14, fontWeight: '600', lineHeight: 20 },
  caption: { color: c.muted, fontSize: 12, lineHeight: 19 },
  event: { padding: 14, backgroundColor: c.bg, borderRadius: 14, gap: 9 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 }, time: { color: c.accent, fontSize: 11, lineHeight: 18, fontWeight: '600' },
  note: { padding: 12, borderRadius: 12, backgroundColor: c.raised, gap: 6 },
});
