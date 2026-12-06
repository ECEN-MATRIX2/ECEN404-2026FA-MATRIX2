import { StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import Screen from '../components/Screen';
import MotorStatusCard from '../components/MotorStatusCard';
import RideHistory from '../components/RideHistory';
import { useTelemetry } from '../context/TelemetryContext';
import { dashboardTheme as c } from '../styles/theme';
import { batteryPresentation } from '../lib/batteryTelemetry';

const value = (reading: number | null | undefined, digits = 1) => reading == null ? '—' : reading.toFixed(digits);

export default function DiagnosticsScreen() {
  const { telemetryState: state } = useTelemetry();
  const { latest, connectionState, isTelemetryLost, isStale, activeAlerts, lastPacketReceivedAtMs } = state;
  const connected = connectionState === 'connected';
  const battery = batteryPresentation(latest);
  const status = !connected ? connectionState === 'connecting' ? 'Connecting' : 'Offline'
    : isTelemetryLost ? 'Waiting for data' : isStale ? 'Partial telemetry' : 'Live telemetry';
  return <Screen dark showStatusBar={false}>
    <View style={s.stack}>
      <View style={s.header}>
        <View style={s.icon}><Icon name="pulse" size={25} color={c.accent} /></View>
        <View style={s.grow}><Text style={s.eyebrow}>YOUR SCOOTER</Text><Text style={s.title}>Diagnostics</Text></View>
      </View>
      <Text style={s.subtitle}>Motor health, live readings, and every ride.</Text>
      <View style={s.card}>
        <View style={s.row}>
          <View style={s.grow}><Text style={s.eyebrow}>CONNECTION</Text><Text style={s.status}>{status}</Text></View>
          <View style={s.badge}><Icon name={connected ? 'bluetooth-connect' : 'bluetooth-off'} size={16} color={c.accent} /><Text style={s.badgeText}>{connected ? 'Connected' : 'Not connected'}</Text></View>
        </View>
        <Text style={s.caption}>{lastPacketReceivedAtMs === null ? 'Connect your scooter to see its latest readings.' : `Updated ${new Date(lastPacketReceivedAtMs).toLocaleTimeString()}`}</Text>
        <View style={s.metrics}>
          {[
            ['SPEED', value(latest?.wheel_speed_mph), 'mph'],
            ['MOTOR VM', value(latest?.motor_vm_v, 2), 'V'],
            ['BATTERY %', value(latest?.battery_percent), '%'],
          ].map(([label, number, unit]) => <View key={label} style={s.metric}>
            <Text style={s.eyebrow}>{label}</Text><Text style={s.number}>{number}<Text style={s.unit}> {unit}</Text></Text>
          </View>)}
        </View>
        <Text style={s.caption}>{battery.description}</Text>
      </View>
      <View style={s.card}>
        <View style={s.row}><Icon name={activeAlerts.length ? 'alert-circle-outline' : 'check-circle-outline'} size={21} color={c.accent} /><Text style={s.sectionTitle}>{activeAlerts.length ? 'Needs attention' : 'All clear'}</Text></View>
        {activeAlerts.length ? activeAlerts.map(alert => <View key={alert} style={s.alert}>
          <View style={s.dot} /><Text style={[s.caption, s.grow]}>{alert}</Text>
        </View>) : <Text style={s.caption}>No active issues reported by your scooter.</Text>}
      </View>
      <MotorStatusCard />
      <RideHistory />
    </View>
  </Screen>;
}

const s = StyleSheet.create({
  stack: { gap: 16 }, header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { height: 48, width: 48, borderRadius: 16, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 }, eyebrow: { color: c.muted, fontSize: 9, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: c.text, fontSize: 29, fontWeight: '700', letterSpacing: -0.7, marginTop: 3 },
  subtitle: { color: c.muted, fontSize: 13, lineHeight: 19, marginBottom: 4 },
  card: { borderRadius: 22, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, padding: 18, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  status: { color: c.text, fontSize: 19, fontWeight: '600', marginTop: 6 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 18, padding: 8, backgroundColor: c.raised },
  badgeText: { color: c.accent, fontSize: 10, fontWeight: '600' },
  caption: { color: c.muted, fontSize: 12, lineHeight: 18 },
  metrics: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: c.border, paddingTop: 16, gap: 8 },
  metric: { flex: 1, gap: 8 }, number: { color: c.text, fontSize: 23, fontWeight: '600' }, unit: { color: c.muted, fontSize: 11 },
  sectionTitle: { color: c.text, fontSize: 16, fontWeight: '700' },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 8 }, dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: c.accent },
});
