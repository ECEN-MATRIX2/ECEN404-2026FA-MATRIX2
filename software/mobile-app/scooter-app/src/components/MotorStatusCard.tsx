import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import { useConnection } from '../context/ConnectionContext';
import { useTelemetry } from '../context/TelemetryContext';
import { supportsMotorRecovery } from '../lib/motorRecovery';
import { motorErrorText, motorLinkFresh, RESET_RESULTS } from '../lib/motorProtocol';
import { dashboardTheme as c } from '../styles/theme';

const amps = (value?: number | null) => value == null ? '--' : value.toFixed(2);

export default function MotorStatusCard() {
  const { connectionState, clearMotorFault, clearFaultAndEnable, faultClearStatus, recoverConnection } = useConnection();
  const { telemetryState } = useTelemetry();
  const { latest, lastMotorFault, isStale, isTelemetryLost } = telemetryState;
  const [details, setDetails] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [recoveryError, setRecoveryError] = useState('');
  const available = connectionState === 'connected' && !isStale && !isTelemetryLost && motorLinkFresh(latest);
  const packet = available ? latest : null;
  const recoverySupported = supportsMotorRecovery(latest);
  const actionLabel = recoverySupported ? "Clear fault & enable" : "Clear fault";
  const uncertain = faultClearStatus?.uncertain === true;
  const pending = !uncertain && faultClearStatus?.pending;
  const controllerBusy = packet?.motor_operation_pending === true || packet?.reset_state === 'pending';
  // Eligibility is checked against the raw receipt age at the actual tap.
  // Keep the button stable between packets instead of pulsing its opacity.
  const disabled = !available || pending || controllerBusy || uncertain || packet?.reset_request_id == null || (recoverySupported && packet?.motor_simulated === true);
  async function recover() {
    setRecovering(true);
    setRecoveryError('');
    try { await recoverConnection(); }
    catch (error) { setRecoveryError(error instanceof Error ? error.message : 'Bluetooth recovery failed. Toggle Bluetooth off and on, then connect again.'); }
    finally { setRecovering(false); }
  }
  return <View style={s.card}>
    <View style={s.header}>
      <View style={s.icon}><Icon name="engine-outline" size={22} color={c.accent} /></View>
      <View style={s.grow}><Text style={s.title}>Motor status</Text><Text style={s.caption}>{available ? 'Live controller feedback' : 'Waiting for motor telemetry'}</Text></View>
      <View style={s.badge}><Text style={s.badgeText}>{packet?.motor_state?.replace(/_/g, ' ') ?? 'Unknown'}</Text></View>
    </View>
    <View style={s.summary}>
      <Text style={s.eyebrow}>CURRENT STATUS</Text>
      <Text style={s.message}>{motorErrorText(packet)}</Text>
      {recoverySupported && <View style={s.row}>
        <Icon name={packet?.motor_throttle_enabled === true ? 'check-circle-outline' : 'shield-outline'} size={18} color={c.accent} />
        <Text style={s.resultTitle}>Throttle: {packet?.motor_throttle_enabled === true ? 'Armed' : packet?.motor_throttle_enabled === false ? 'Not armed' : 'Unknown'}</Text>
      </View>}
      {!available && <Text style={s.caption}>Communication loss does not mean the motor has stopped.</Text>}
    </View>
    <View style={s.metrics}>
      <View style={s.grow}><Text style={s.caption}>Phase current</Text><Text style={s.metric}>{amps(packet?.motor_phase_a)} <Text style={s.unit}>A</Text></Text></View>
      <View style={s.divider} />
      <View style={s.grow}><Text style={s.caption}>Estimated bus current</Text><Text style={s.metric}>{amps(packet?.motor_bus_est_a)} <Text style={s.unit}>A</Text></Text></View>
    </View>
    {!!faultClearStatus?.message && <View accessibilityLiveRegion="polite" style={[s.result, uncertain && s.unknownResult]}>
      <View style={s.row}>
        {pending ? <ActivityIndicator size="small" color={c.accent} /> : <Icon name={uncertain ? 'help-circle-outline' : 'information-outline'} size={19} color={c.accent} />}
        <Text style={s.resultTitle}>{uncertain ? (faultClearStatus.message.startsWith('BLE write failed') ? 'Could not send command' : 'No response') : pending ? (faultClearStatus.stage === 'enable' ? 'Enabling throttle' : 'Clearing fault') : 'Last motor action'}</Text>
      </View>
      <Text style={s.caption}>{faultClearStatus.message}</Text>
      {uncertain && <Text style={s.caption}>Reconnect to check the motor status. The motor action will not be resent.</Text>}
    </View>}
    {uncertain || recovering || (!!recoveryError && connectionState !== 'connected') ? <Pressable accessibilityRole="button" accessibilityLabel="Reconnect scooter" disabled={recovering}
      onPress={() => void recover()} style={({ pressed }) => [s.button, pressed && s.pressed, recovering && s.disabled]}>
      <Icon name="bluetooth-off" size={18} color="#FFFFFF" /><Text style={s.buttonText}>{recovering ? 'Reconnecting...' : 'Reconnect scooter'}</Text>
    </Pressable> : <Pressable accessibilityRole="button" accessibilityLabel={actionLabel} disabled={disabled}
      onPress={() => void (recoverySupported ? clearFaultAndEnable() : clearMotorFault())} style={({ pressed }) => [s.button, pressed && s.pressed, disabled && s.disabled]}>
      {pending ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Icon name="restart" size={18} color="#FFFFFF" />}
      <Text style={s.buttonText}>{pending ? (faultClearStatus?.stage === 'enable' ? 'Enabling throttle...' : 'Waiting for acknowledgement...') : actionLabel}</Text>
    </Pressable>}
    {!!recoveryError && <Text style={s.caption}>{recoveryError}</Text>}
    {controllerBusy && !pending && <Text style={s.caption}>The controller reports an operation in progress. Waiting for it to finish.</Text>}
    <Text style={s.footnote}>{recoverySupported
      ? 'Tap Clear fault & enable to start a manual action. No automatic retry. Release the throttle to idle before clearing. After confirmed arming, move the throttle deliberately to ride.'
      : 'Clear-only mode. App throttle enabling requires live v4.3 firmware. Use local GUI Enable after clearing.'}</Text>
    {lastMotorFault && <View style={s.history}>
      <View style={s.row}><Icon name="history" size={17} color={c.muted} /><Text style={s.resultTitle}>Last recorded fault</Text></View>
      <Text style={s.caption}>Motor {lastMotorFault.motorCode ?? 'unknown'} / Throttle {lastMotorFault.throttleCode ?? 'unknown'}</Text>
      <Text style={s.caption}>Received {new Date(lastMotorFault.receivedAt).toLocaleString()}</Text>
      <Text style={s.caption}>ESP timestamp: {lastMotorFault.espMs ?? 'unknown'} ms</Text>
    </View>}
    <Pressable accessibilityRole="button" accessibilityLabel="Motor technical details" accessibilityState={{ expanded: details }} onPress={() => setDetails(value => !value)} style={s.detailsToggle}>
      <Text style={s.detailsText}>Technical details</Text><Icon name={details ? 'chevron-up' : 'chevron-down'} size={19} color={c.accent} />
    </Pressable>
    {details && <View style={s.detailContent}>
      {recoverySupported && <>
        <Text style={s.caption}>ESP boot: {latest?.esp_boot_id} / Operation: {latest?.motor_operation_id} / Stage: {latest?.motor_operation_stage} / State: {latest?.motor_operation_state}</Text>
        <Text style={s.caption}>Last operation: {latest?.motor_operation_reason || 'None'}</Text>
        <Text style={s.caption}>Enable request: {latest?.motor_enable_request_id ?? '--'} / Attempts: {latest?.motor_enable_attempts ?? 0}</Text>
        <Text style={s.caption}>Enable result: {latest?.motor_enable_result == null ? 'No acknowledgement' : RESET_RESULTS[latest.motor_enable_result] ?? 'Unknown result'}{latest?.motor_enable_reason ? ` (${latest.motor_enable_reason})` : ''}</Text>
      </>}

      <Text style={s.caption}>Reset request: {latest?.reset_request_id ?? '--'} / State: {latest?.reset_state ?? 'Unknown'} / Attempts: {latest?.reset_attempts ?? '--'}</Text>
      {latest?.reset_result != null && <Text style={s.caption}>Result {latest.reset_result}: {RESET_RESULTS[latest.reset_result] ?? 'Unknown result'}{latest.reset_reason ? ` (${latest.reset_reason})` : ''}</Text>}
      {latest?.reset_result === 4 && <Text style={s.caption}>VM off resets idle qualification; result 4 is expected even at 0.5 V.</Text>}
      {lastMotorFault && <Text style={s.caption}>Fault snapshot: VM {lastMotorFault.vm ?? 'unknown'} V / Phase {lastMotorFault.phase ?? 'unknown'} A</Text>}
      <Text style={s.caption}>Throttle requests 0-2 A sampled phase-current magnitude. No speed target or FOC.</Text>
    </View>}
  </View>;
}
const s = StyleSheet.create({
  card: { padding: 18, gap: 16, borderRadius: 22, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  icon: { width: 42, height: 42, borderRadius: 14, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1, minWidth: 100, gap: 4 },
  title: { color: c.text, fontWeight: '700', fontSize: 16 },
  caption: { color: c.muted, fontSize: 12, lineHeight: 18 },
  badge: { backgroundColor: c.raised, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20 },
  badgeText: { color: c.accent, fontSize: 10, fontWeight: '700' },
  summary: { gap: 7, padding: 14, borderRadius: 14, backgroundColor: c.bg },
  eyebrow: { color: c.muted, fontSize: 9, letterSpacing: 1.3, fontWeight: '700' },
  message: { color: c.text, fontSize: 13, lineHeight: 20, fontWeight: '500' },
  metrics: { flexDirection: 'row', gap: 16, alignItems: 'center' },
  divider: { width: 1, height: 36, backgroundColor: c.border },
  metric: { color: c.text, fontSize: 24, fontWeight: '600' },
  unit: { color: c.muted, fontSize: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  result: { gap: 7, padding: 13, borderRadius: 14, backgroundColor: c.bg },
  unknownResult: { borderWidth: 1, borderColor: c.border, backgroundColor: c.raised },
  resultTitle: { color: c.text, fontWeight: '600', fontSize: 12 },
  button: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 9, backgroundColor: c.accent, minHeight: 48, borderRadius: 14, padding: 12 },
  buttonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13, flexShrink: 1 },
  disabled: { opacity: 0.45 }, pressed: { opacity: 0.8 },
  footnote: { color: c.muted, fontSize: 11, lineHeight: 16, textAlign: 'center' },
  history: { borderTopWidth: 1, borderTopColor: c.border, paddingTop: 14, gap: 5 },
  detailsToggle: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  detailsText: { color: c.accent, fontWeight: '600', fontSize: 12 }, detailContent: { gap: 8 },
});
