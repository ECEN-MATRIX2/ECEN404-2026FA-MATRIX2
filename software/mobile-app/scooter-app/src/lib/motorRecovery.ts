import type { TelemetryV1 } from './telemetryValidation';
import { motorLinkFresh, RESET_RESULTS, type FaultClearStatus, type ResetQueueReply } from './motorProtocol';

export const CLEAR_AND_ENABLE_COMMAND = '{"cmd":"motor_clear_fault_and_enable"}\n';
export const RECOVERY_WAIT_MS = 6000;

export function supportsMotorRecovery(packet: TelemetryV1 | null): boolean {
  return !!packet && packet.esp_revision === '4.3' && packet.motor_fw_protocol === 'NIU2'
    && packet.esp_boot_id != null && packet.motor_operation_id != null
    && packet.motor_operation_state !== undefined && packet.motor_operation_pending !== undefined
    && packet.motor_throttle_enabled !== undefined;
}

// The ESP owns the clear -> enable sequence. This observer never sends ENABLE
// or retries an action, and legacy reset_state cannot complete this operation.
export class MotorRecoveryController {
  status: FaultClearStatus = { kind: 'clear_and_enable', pending: false, message: '', requestId: null };
  statusQueryNeeded = false;
  private tracking = false;
  private bootId = 0;
  private baselineId = 0;
  private baselineSignature = '';
  private baselineResetState: string | undefined;
  private lastEspMs = 0;
  private startedAt = 0;
  private signature(packet: TelemetryV1) {
    return JSON.stringify([packet.motor_operation_kind, packet.motor_operation_stage, packet.motor_operation_state, packet.motor_operation_reason]);
  }
  begin(packet: TelemetryV1 | null, now: number, connected: boolean): boolean {
    if (this.status.pending || this.status.uncertain) return false;
    if (!connected || !supportsMotorRecovery(packet) || !motorLinkFresh(packet)
      || packet!.motor_simulated === true || packet!.motor_operation_pending || packet!.motor_operation_state === 'pending') {
      this.status = { kind: 'clear_and_enable', pending: false, requestId: null, message: 'Wait for live v4.3 motor telemetry with no operation pending.' };
      return false;
    }
    this.bootId = packet!.esp_boot_id!;
    this.baselineId = packet!.motor_operation_id!;
    this.baselineSignature = this.signature(packet!);
    this.baselineResetState = packet!.reset_state;
    this.lastEspMs = packet!.ts_ms;
    this.startedAt = now;
    this.tracking = true;
    this.statusQueryNeeded = false;
    this.status = { kind: 'clear_and_enable', pending: true, requestId: null, bootId: this.bootId, stage: 'clear', message: 'Waiting for ESP to clear the fault...' };
    return true;
  }
  queue(reply: ResetQueueReply) {
    if (!this.tracking || this.status.requestId !== null) return;
    if (reply.reset_queued) {
      if (!this.status.uncertain) this.status = { ...this.status, message: 'Queued at ESP; waiting for confirmed fault clear...' };
    } else {
      this.tracking = false;
      this.status = { ...this.status, pending: false, uncertain: false, message: `Clear and enable rejected: ${reply.reason ?? 'Unknown reason'}` };
    }
  }
  observe(packet: TelemetryV1, now = Date.now()) {
    if (!supportsMotorRecovery(packet)) return;
    if (!this.tracking) {
      // Adopt only an existing active operation on the first observation, never
      // resurrect an action cancelled locally or infer success from old history.
      if (this.status.message || packet.motor_operation_kind !== 'clear_and_enable' || !packet.motor_operation_pending) return;
      this.bootId = packet.esp_boot_id!;
      this.baselineId = packet.motor_operation_id! - 1;
      this.lastEspMs = packet.ts_ms;
      this.startedAt = now;
      this.tracking = true;
      this.status = { ...this.status, pending: true, bootId: this.bootId };
    }
    if (packet.esp_boot_id !== this.bootId || packet.ts_ms < this.lastEspMs) {
      this.cancel('Controller restarted; operation cancelled. Throttle state unknown until fresh MCU status.');
      return;
    }
    this.lastEspMs = packet.ts_ms;
    if (packet.reset_state === 'cancelled_motor_reboot' && this.baselineResetState !== 'cancelled_motor_reboot') {
      this.cancel('Motor reboot cancelled the operation. Check current throttle status.'); return;
    }
    const id = packet.motor_operation_id!;
    // Firmware can reject queued work before allocating an operation ID.
    if (id === 0 && packet.motor_operation_kind === 'clear_and_enable'
      && packet.motor_operation_state === 'failed' && !packet.motor_operation_pending
      && this.signature(packet) !== this.baselineSignature && this.status.requestId === null) {
      this.finish(packet.motor_operation_reason || 'ESP could not start clear and enable.'); return;
    }
    if (id < this.baselineId || (this.status.requestId !== null && id !== this.status.requestId)) {
      this.cancel('Motor restarted or operation changed; outcome unknown. Check current throttle status.'); return;
    }
    if (id <= this.baselineId) return;
    if (packet.motor_operation_kind !== 'clear_and_enable') {
      this.cancel('A different motor operation was reported; clear and enable cancelled.'); return;
    }
    this.status = { ...this.status, requestId: id, stage: packet.motor_operation_stage };
    const reason = packet.motor_operation_reason;
    if (packet.motor_operation_pending || packet.motor_operation_state === 'pending') {
      if (!this.status.uncertain) this.status = { ...this.status, message: packet.motor_operation_stage === 'enable'
        ? 'Fault cleared; waiting for throttle-enable acknowledgement...' : 'Waiting for fault-clear acknowledgement...' };
      return;
    }
    switch (packet.motor_operation_state) {
      case 'succeeded':
        if (packet.motor_operation_stage === 'enable' && packet.motor_clear_result === 1
          && packet.motor_enable_result === 7 && packet.motor_enable_request_id === id + 1
          && motorLinkFresh(packet) && packet.motor_throttle_enabled === true) {
          this.finish('Fault cleared; throttle armed. Waiting for deliberate throttle movement.');
        } else this.uncertain('Enable success is not confirmed by current MCU status. Throttle state unknown.');
        break;
      case 'failed': {
        const detail = packet.motor_enable_reason || (packet.motor_enable_result != null ? RESET_RESULTS[packet.motor_enable_result] : '');
        this.finish(`${reason || (packet.motor_clear_result === 1 ? 'Fault cleared; enable failed' : 'Fault clear failed')}${detail ? ` - ${detail}` : ''}`);
        break;
      }
      case 'unknown': this.uncertain(reason || 'Fault cleared; enable acknowledgement missing. Throttle state unknown.'); break;
      case 'cancelled': this.cancel(`${reason || 'Operation cancelled'}. Cancellation is not STOP; check current throttle status.`); break;
    }
  }
  private finish(message: string) {
    this.tracking = false;
    this.statusQueryNeeded = false;
    this.status = { ...this.status, pending: false, uncertain: false, message };
  }
  cancel(message = 'Clear and enable cancelled by disconnect. Throttle may be armed; cancellation is not STOP.') {
    if (this.tracking || this.status.pending || this.status.uncertain) this.finish(message);
    this.tracking = false;
    this.statusQueryNeeded = false;
  }
  uncertain(message = 'No acknowledgement - throttle state unknown') {
    if (this.tracking) this.status = { ...this.status, pending: false, uncertain: true, message };
  }
  tick(now: number) {
    if (this.status.pending && now - this.startedAt >= RECOVERY_WAIT_MS) {
      this.uncertain();
      this.statusQueryNeeded = true;
    }
  }
}
