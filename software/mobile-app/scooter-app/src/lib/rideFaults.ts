import { BLE_RECEIVE_TIMEOUT_MS, motorLinkFresh } from './motorProtocol';
import type { TelemetryV1 } from './telemetryValidation';

export type RecordedRidePacket = { sequence: number; received_at: string; payload: TelemetryV1 };
export type RideFaultEvent = {
  id: string; at: string | null; kind: 'fault' | 'cleared' | 'gap'; title: string; detail: string; estimated?: boolean;
};

// Names match motor_client.h in the v4.3 ESP firmware. Unknown/new codes remain
// visible by number, rather than being treated as a healthy status.
const motorNames = ['None', 'Gate-driver fault', 'Invalid Hall code', 'Hall sequence / reverse rotation',
  'Stall under applied drive', 'Control loop stalled', 'Phase current >= 4 A', 'Current sensor / calibration',
  'Motor temperature sensor', 'PCB temperature sensor', 'Motor overtemperature', 'PCB >= 80 C',
  'VM outside permitted range', 'Legacy overspeed', 'Gate-driver configuration', 'Legacy host timeout', 'Legacy tracking error'];
const throttleNames = ['None', 'Throttle outside 0.20–3.10 V for 50 ms', 'Throttle samples stale', 'Watchdog reset — inspect before clearing'];
const code = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;

export function buildRideFaultTimeline(records: RecordedRidePacket[]) {
  const events: RideFaultEvent[] = [];
  const previous: Record<'motor' | 'throttle', number | null> = { motor: null, throttle: null };
  let last: RecordedRidePacket | null = null;
  let controllerFault = false;
  let unknown = false;
  let hasFaultData = false;
  let incomplete = false;
  let faultCount = 0;
  let lastReason = '';
  const sorted = [...records].sort((a, b) => a.sequence - b.sequence);
  function resetKnowledge() { previous.motor = null; previous.throttle = null; controllerFault = false; lastReason = ''; }

  for (const record of sorted) {
    const packet = record.payload;
    const time = Date.parse(record.received_at);
    const at = Number.isFinite(time) ? record.received_at : null;
    const add = (kind: RideFaultEvent['kind'], title: string, detail: string) =>
      events.push({ id: `${record.sequence}-${events.length}`, at, kind, title, detail });
    if (!packet || typeof packet !== 'object' || Array.isArray(packet)) {
      add('gap', 'Unreadable recorded sample', 'Fault status for this sample is unknown.');
      resetKnowledge(); incomplete = true; unknown = true; last = null; continue;
    }
    const lastTime = last ? Date.parse(last.received_at) : NaN;
    const restarted = last && (packet.ts_ms < last.payload.ts_ms || (packet.esp_boot_id != null && last.payload.esp_boot_id != null && packet.esp_boot_id !== last.payload.esp_boot_id));
    const gap = last && (record.sequence !== last.sequence + 1 || (Number.isFinite(time) && Number.isFinite(lastTime)
      && (time - lastTime >= BLE_RECEIVE_TIMEOUT_MS || time < lastTime)));
    if (restarted || gap) {
      add('gap', restarted ? 'Controller telemetry restarted' : 'Recording gap', 'Fault status during this interval is unknown.');
      resetKnowledge(); incomplete = true; unknown = true;
    }
    if (!at) incomplete = true;
    const motor = code(packet.motor_fault_code ?? packet.motor_fault);
    const throttle = code(packet.throttle_fault_code);
    if (!motorLinkFresh(packet) || (motor === null && throttle === null && packet.motor_state !== 'FAULT')) {
      if (last && !unknown) add('gap', 'Fault status unavailable', 'No fresh fault feedback was recorded.');
      resetKnowledge(); incomplete = true; unknown = true; last = record; continue;
    }
    hasFaultData = true;
    if (motor === null || throttle === null) incomplete = true;
    const reason = typeof packet.motor_error_reason === 'string' && !['none', 'unknown'].includes(packet.motor_error_reason.toLowerCase()) ? packet.motor_error_reason : '';
    // A fresh, same-boot history update can reveal a transient fault between
    // BLE samples. Never import a latched fault from before this recording.
    const faultUptime = code(packet.last_fault_esp_ms);
    if (last && !restarted && packet.esp_boot_id != null && packet.esp_boot_id === last.payload.esp_boot_id
      && faultUptime !== null && faultUptime > last.payload.ts_ms && faultUptime <= packet.ts_ms) {
      for (const [channel, active, oldActive, historyCode, names] of [
        ['motor', motor, code(last.payload.motor_fault_code ?? last.payload.motor_fault), code(packet.last_motor_fault_code), motorNames],
        ['throttle', throttle, code(last.payload.throttle_fault_code), code(packet.last_throttle_fault_code), throttleNames],
      ] as const) {
        if (active !== 0 || oldActive !== 0 || historyCode === null || historyCode === 0) continue;
        const estimatedTime = time - (packet.ts_ms - faultUptime);
        const canEstimate = Number.isFinite(estimatedTime) && Number.isFinite(lastTime) && estimatedTime >= lastTime && estimatedTime <= time;
        events.push({ id: `${record.sequence}-${events.length}`, at: canEstimate ? new Date(estimatedTime).toISOString() : at,
          estimated: canEstimate, kind: 'fault', title: `${channel === 'motor' ? 'Motor' : 'Throttle'} fault ${historyCode} reported between samples`,
          detail: `${names[historyCode] ?? 'Unrecognized fault code'}. Reported in controller history. Exact start and clear times were not sampled.` });
        faultCount++;
      }
    }
    for (const [channel, next] of [['motor', motor], ['throttle', throttle]] as const) {
      const before = previous[channel];
      const label = channel === 'motor' ? 'Motor' : 'Throttle';
      const names = channel === 'motor' ? motorNames : throttleNames;
      if (next === null) { previous[channel] = null; continue; }
      if (next > 0 && next !== before) {
        const observation = before === null ? 'Present when fresh fault feedback became available.' : before > 0 ? `Replaced ${channel} fault ${before}.` : 'First detected in this reading.';
        add('fault', `${label} fault ${next}`, `${names[next] ?? 'Unrecognized fault code'}. ${observation}${reason ? ` Controller: ${reason}` : ''}`);
        faultCount++;
      } else if (next === 0 && before !== null && before > 0) {
        add('cleared', `${label} fault ${before} cleared`, `${names[before] ?? 'Fault'} is no longer reported in fresh telemetry.`);
      } else if (next > 0 && reason && lastReason && reason !== lastReason) {
        add('fault', `${label} fault ${next} details updated`, reason);
      }
      previous[channel] = next;
    }
    // A FAULT state remains meaningful even when explicit fault codes are absent
    // or contradictory. Latched last_* history is not a current fault report.
    const generic = packet.motor_state === 'FAULT' && !(motor && motor > 0) && !(throttle && throttle > 0);
    if (generic && !controllerFault) { add('fault', 'Controller reported a fault', reason || 'No active fault code was included in this reading.'); faultCount++; }
    if (controllerFault && !generic && motor === 0 && throttle === 0) add('cleared', 'Controller fault cleared', 'Fresh telemetry reports no motor or throttle fault.');
    controllerFault = generic;
    lastReason = reason; unknown = false; last = record;
  }
  const activeAtEnd = [previous.motor && previous.motor > 0 ? `Motor fault ${previous.motor}` : '',
    previous.throttle && previous.throttle > 0 ? `Throttle fault ${previous.throttle}` : '', controllerFault ? 'Controller fault' : ''].filter(Boolean);
  return { events, faultCount, hasFaultData, incomplete, activeAtEnd };
}
