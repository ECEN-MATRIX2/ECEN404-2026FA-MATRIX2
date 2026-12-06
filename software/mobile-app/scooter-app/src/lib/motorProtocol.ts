import type { TelemetryV1 } from './telemetryValidation';

export const CLEAR_FAULT_COMMAND = '{"cmd":"motor_clear_fault"}\n';
export const BLE_RECEIVE_TIMEOUT_MS = 3000;
export const MOTOR_STATUS_TIMEOUT_MS = 1000;

export function motorLinkFresh(packet: TelemetryV1 | null, elapsedMs = 0): boolean {
  if (!packet || packet.motor_link_ok === false) return false;
  if (['4.2', '4.3'].includes(packet.esp_revision ?? '') && (packet.motor_link_ok !== true || packet.motor_rx_age_ms == null)) return false;
  return elapsedMs < BLE_RECEIVE_TIMEOUT_MS && (packet.motor_rx_age_ms == null
    ? true : packet.motor_rx_age_ms + elapsedMs <= MOTOR_STATUS_TIMEOUT_MS);
}

export function liveMotorPacket(packet: TelemetryV1, available: boolean): TelemetryV1 {
  if (available) return packet;
  return { ...packet, motor_link_ok: false, wheel_speed_mph: null, battery_percent: null,
    motor_vm_v: null, motor_phase_a: null, motor_bus_est_a: null, motor_running: null,
    motor_charging: null, motor_fault: null, motor_fault_code: null, throttle_fault_code: null,
    motor_state: null, motor_error_reason: null, motor_throttle_enabled: null };
}

export function motorErrorText(packet: TelemetryV1 | null): string {
  if (!motorLinkFresh(packet)) return 'Unknown';
  const motor = packet!.motor_fault_code ?? packet!.motor_fault;
  const throttle = packet!.throttle_fault_code;
  const codes = [motor != null ? `Motor ${motor}` : 'Motor unknown', throttle != null ? `Throttle ${throttle}` : 'Throttle unknown'];
  const hasFault = (motor != null && motor !== 0) || (throttle != null && throttle !== 0);
  const reason = packet!.motor_state === 'WAIT_TORQUE' ? 'Increase throttle or return to idle'
    : packet!.motor_error_reason || (hasFault ? 'Fault reported' : motor === 0 && throttle === 0 ? 'No fault reported' : 'Unknown');
  return `${reason} (${codes.join('; ')})`;
}

export const RESET_RESULTS: Record<number, string> = {
  0: 'No acknowledgement - state unknown', 1: 'Fault cleared; motor stopped',
  2: 'Drive running', 3: 'Wheel moving', 4: 'Idle qualification not ready',
  5: 'VM outside startup range 34-38 V', 6: 'Sensors/charge prerequisites not ready',
  7: 'Throttle armed; waiting for deliberate throttle movement', 8: 'Fault still active',
  9: 'Fresh successful clear required', 10: 'Enable preparation failed',
};
export type ResetQueueReply = { reset_queued: boolean; reason?: string };
export function parseResetQueueReply(line: string): ResetQueueReply | null {
  try {
    const value = JSON.parse(line);
    return value && typeof value.reset_queued === 'boolean'
      ? { reset_queued: value.reset_queued, reason: typeof value.reason === 'string' ? value.reason : undefined } : null;
  } catch { return null; }
}
export type FaultClearStatus = {
  pending: boolean; uncertain?: boolean; message: string; requestId: number | null;
  kind?: 'clear_only' | 'clear_and_enable'; stage?: 'idle' | 'clear' | 'enable'; bootId?: number;
};

// This state machine never sends or retries commands. Only a deliberate begin()
// may authorize one write. Refs in the provider make duplicate taps synchronous.
export class FaultClearController {
  status: FaultClearStatus = { pending: false, message: '', requestId: null };
  private baseline = 0;
  private startedAt = 0;
  private lastEspMs: number | null = null;
  private lastRequestId: number | null = null;
  begin(packet: TelemetryV1 | null, now: number, connected: boolean): boolean {
    if (this.status.pending || this.status.uncertain) return false;
    if (!connected || !motorLinkFresh(packet) || packet?.reset_request_id == null || packet.reset_state === 'pending') {
      this.status = { pending: false, message: 'Wait for a live motor link and an idle reset request.', requestId: null };
      return false;
    }
    this.baseline = packet.reset_request_id;
    this.lastRequestId = packet.reset_request_id;
    this.lastEspMs = packet.ts_ms;
    this.startedAt = now;
    this.status = { pending: true, message: 'Waiting for ESP and motor acknowledgement...', requestId: null };
    return true;
  }
  queue(reply: ResetQueueReply) {
    if ((!this.status.pending && !this.status.uncertain) || this.status.requestId !== null) return;
    if (reply.reset_queued) this.status = { ...this.status, message: 'Queued at ESP; waiting for motor acknowledgement...' };
    else this.status = { pending: false, requestId: null, message: `Clear fault rejected: ${reply.reason ?? 'unknown reason'}` };
  }
  observe(packet: TelemetryV1, now = Date.now()) {
    const reboot = (this.lastEspMs !== null && packet.ts_ms < this.lastEspMs)
      || (this.lastRequestId !== null && packet.reset_request_id != null && packet.reset_request_id < this.lastRequestId);
    this.lastEspMs = packet.ts_ms;
    if (packet.reset_request_id != null) this.lastRequestId = packet.reset_request_id;
    if (!this.status.pending && !this.status.uncertain) {
      // Also bound the wait when connecting to an ESP request already in flight.
      // Tracking that request does not send or replay a command.
      if (packet.reset_state !== 'pending' || packet.reset_request_id == null) return;
      this.baseline = packet.reset_request_id - 1;
      this.startedAt = now;
      this.status = { pending: true, requestId: packet.reset_request_id, message: 'ESP request in progress; waiting for acknowledgement...' };
    }
    if (reboot) {
      this.cancel('Clear fault cancelled; motor/ESP reboot or cancellation.'); return;
    }
    const id = packet.reset_request_id;
    if (id == null || id <= this.baseline) return;
    if (this.status.requestId !== null && id !== this.status.requestId) {
      this.cancel('Clear fault cancelled; request changed.'); return;
    }
    if (packet.reset_state === 'cancelled_motor_reboot' || packet.reset_state === 'cancelled') {
      this.cancel('Clear fault cancelled; motor/ESP reboot or cancellation.'); return;
    }
    this.status = { ...this.status, requestId: id };
    const state = packet.reset_state;
    if (state === 'pending') {
      if (this.status.uncertain) return;
      this.status = { ...this.status, message: `Waiting for motor acknowledgement (ESP attempts: ${packet.reset_attempts ?? 0})...` };
      return;
    }
    let message: string;
    switch (state) {
      case 'cleared': message = 'Fault cleared; motor stopped'; break;
      case 'refused': message = `Clear fault refused: ${packet.reset_reason || RESET_RESULTS[packet.reset_result ?? 0] || 'Unknown reason'}`; break;
      case 'unacknowledged': message = 'No acknowledgement - state unknown'; break;
      case 'link_unavailable': case 'request_id_exhausted': case 'uart_tx_failed':
        message = `Clear fault failed: ${state}${packet.reset_reason ? ` - ${packet.reset_reason}` : ''}`; break;
      default: return;
    }
    this.status = { pending: false, requestId: id, message };
  }
  cancel(message = 'Clear fault cancelled by BLE disconnect; not resent.') {
    if (this.status.pending || this.status.uncertain) this.status = { ...this.status, pending: false, uncertain: false, message };
    this.lastEspMs = null;
    this.lastRequestId = null;
  }
  uncertain(message = 'No acknowledgement - state unknown') {
    // Keep duplicate taps locked until a terminal status or disconnect. A write
    // error/timeout does not prove that the ESP failed to receive the request.
    if (this.status.pending || this.status.uncertain) this.status = { ...this.status, pending: false, uncertain: true, message };
  }
  tick(now: number) {
    if (this.status.pending && now - this.startedAt >= 15000) this.uncertain();
  }
}
