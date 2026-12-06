import type { TelemetryV1 } from '../../lib/telemetryValidation';

export const motorV43: TelemetryV1 = {
  ts_ms: 10000, wheel_speed_mph: 0, motor_vm_v: 36, battery_percent: 50,
  motor_link_ok: true, motor_rx_age_ms: 0, motor_fw_protocol: 'NIU2', esp_revision: '4.3', esp_boot_id: 12345,
  motor_state: 'STOPPED', motor_fault_code: 0, motor_fault: 0, throttle_fault_code: 0,
  motor_error_reason: 'none', motor_running: false, motor_charging: false, motor_simulated: false,
  brake_active: null, motor_throttle_enabled: false,
  reset_request_id: 20, reset_state: 'idle', reset_result: 0, reset_reason: 'no request', reset_attempts: 0,
  motor_operation_id: 20, motor_operation_kind: 'clear_only', motor_operation_stage: 'idle',
  motor_operation_state: 'idle', motor_operation_pending: false, motor_operation_reason: 'none',
  motor_clear_result: null, motor_enable_result: null, motor_enable_reason: null,
  motor_enable_request_id: null, motor_enable_attempts: 0,
  gnss_fix: true, lat: 30, lng: -97, gnss_speed_kph: 0, sats: 8,
};

export const recoverySuccess: TelemetryV1 = {
  ...motorV43, ts_ms: 11000, motor_operation_id: 21, motor_operation_kind: 'clear_and_enable',
  motor_operation_stage: 'enable', motor_operation_state: 'succeeded', motor_operation_pending: false,
  motor_operation_reason: 'Fault cleared; throttle enabled; waiting for throttle movement',
  motor_clear_result: 1, motor_enable_result: 7, motor_enable_request_id: 22, motor_enable_attempts: 1,
  reset_request_id: 21, reset_state: 'cleared', reset_result: 1,
  motor_throttle_enabled: true, motor_state: 'READY',
};
