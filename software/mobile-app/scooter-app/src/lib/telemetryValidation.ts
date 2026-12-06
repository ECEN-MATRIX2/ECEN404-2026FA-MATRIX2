export type TelemetryPacket = {
  ts_ms: number;
  wheel_speed_mph: number | null;
  motor_vm_v: number | null;
  // ESP converts NIU2 socCentiPercent / 100; null when SOC_VALID is unset.
  battery_percent: number | null;
  // NIU2 DEMO_SOC flag: false means MCU-reported, true means demo estimate.
  battery_estimate_demo?: boolean | null;
  motor_running?: boolean | null;
  motor_charging?: boolean | null;
  motor_link_ok?: boolean;
  motor_rx_age_ms?: number | null;
  motor_fw_protocol?: string;
  esp_revision?: string;
  esp_boot_id?: number;
  motor_operation_id?: number;
  motor_operation_kind?: 'clear_only' | 'clear_and_enable';
  motor_operation_stage?: 'idle' | 'clear' | 'enable';
  motor_operation_state?: 'idle' | 'pending' | 'succeeded' | 'failed' | 'cancelled' | 'unknown';
  motor_operation_pending?: boolean;
  motor_operation_reason?: string;
  motor_clear_result?: number | null;
  motor_enable_result?: number | null;
  motor_enable_reason?: string | null;
  motor_enable_request_id?: number | null;
  motor_enable_attempts?: number;
  motor_throttle_enabled?: boolean | null;
  motor_fault?: number | null;
  motor_fault_code?: number | null;
  throttle_fault_code?: number | null;
  motor_error_reason?: string | null;
  motor_state?: string | null;
  fault_vm_v?: number | null;
  fault_phase_a?: number | null;
  last_motor_fault_code?: number | null;
  last_throttle_fault_code?: number | null;
  last_fault_esp_ms?: number | null;
  reset_request_id?: number;
  reset_state?: string;
  reset_result?: number;
  reset_reason?: string;
  reset_attempts?: number;
  motor_phase_a?: number | null;
  motor_bus_est_a?: number | null;
  motor_simulated?: boolean | null;
  motor_tx_open_drain?: boolean;
  vsense_adc_v?: number | null;
  curr_out_v?: number | null;
  curr_out_a?: number | null;
  board_temp_f?: number | null;
  brake_active?: boolean | null;
  gnss_fix?: boolean;
  lat?: number | null;
  lng?: number | null;
  alt_m?: number | null;
  gnss_speed_kph?: number | null;
  sats?: number | null;
  hdop?: number | null;
  date?: string;
  time_utc?: string;
};

export type TelemetryV1 = TelemetryPacket;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

const optionalFields: Record<string, (value: unknown) => boolean> = {
  battery_estimate_demo: (value) => value === null || typeof value === "boolean",
  motor_running: (value) => value === null || typeof value === "boolean",
  motor_charging: (value) => value === null || typeof value === "boolean",
  motor_link_ok: (value) => typeof value === "boolean",
  brake_active: (value) => value === null || typeof value === "boolean",
  gnss_fix: (value) => typeof value === "boolean",
  vsense_adc_v: (value) => value === null || isFiniteNumber(value),
  curr_out_v: (value) => value === null || isFiniteNumber(value),
  curr_out_a: (value) => value === null || isFiniteNumber(value),
  board_temp_f: (value) => value === null || isFiniteNumber(value),
  lat: (value) => value === null || (isFiniteNumber(value) && Math.abs(value) <= 90),
  lng: (value) => value === null || (isFiniteNumber(value) && Math.abs(value) <= 180),
  alt_m: (value) => value === null || isFiniteNumber(value),
  gnss_speed_kph: (value) => value === null || isFiniteNumber(value),
  sats: (value) => value === null || (isFiniteNumber(value) && Number.isInteger(value) && value >= 0),
  hdop: (value) => value === null || isFiniteNumber(value),
  date: (value) => typeof value === "string",
  time_utc: (value) => typeof value === "string",
};

const nonnegativeInteger = (value: unknown) => isFiniteNumber(value) && Number.isSafeInteger(value) && value >= 0;
for (const key of ['motor_rx_age_ms', 'motor_fault', 'motor_fault_code', 'throttle_fault_code', 'last_motor_fault_code', 'last_throttle_fault_code', 'last_fault_esp_ms']) {
  optionalFields[key] = value => value === null || nonnegativeInteger(value);
}
for (const key of ['reset_request_id', 'reset_result', 'reset_attempts']) optionalFields[key] = nonnegativeInteger;
for (const key of ['motor_fw_protocol', 'esp_revision', 'reset_state', 'reset_reason']) optionalFields[key] = value => typeof value === 'string';
for (const key of ['motor_state', 'motor_error_reason']) optionalFields[key] = value => value === null || typeof value === 'string';
for (const key of ['fault_vm_v', 'fault_phase_a', 'motor_phase_a', 'motor_bus_est_a']) optionalFields[key] = value => value === null || isFiniteNumber(value);
optionalFields.motor_simulated = value => value === null || typeof value === 'boolean';
optionalFields.motor_tx_open_drain = value => typeof value === 'boolean';
for (const key of ['esp_boot_id', 'motor_operation_id', 'motor_enable_attempts']) optionalFields[key] = nonnegativeInteger;
for (const key of ['motor_clear_result', 'motor_enable_result', 'motor_enable_request_id']) optionalFields[key] = value => value === null || nonnegativeInteger(value);
optionalFields.motor_operation_kind = value => value === 'clear_only' || value === 'clear_and_enable';
optionalFields.motor_operation_stage = value => typeof value === 'string' && ['idle', 'clear', 'enable'].includes(value);
optionalFields.motor_operation_state = value => typeof value === 'string' && ['idle', 'pending', 'succeeded', 'failed', 'cancelled', 'unknown'].includes(value);
optionalFields.motor_operation_pending = value => typeof value === 'boolean';
optionalFields.motor_operation_reason = value => typeof value === 'string';
optionalFields.motor_enable_reason = value => value === null || typeof value === 'string';
optionalFields.motor_throttle_enabled = value => value === null || typeof value === 'boolean';

export function isTelemetryV1(value: unknown): value is TelemetryV1 {
  if (!isObjectRecord(value)) return false;
  return (
    isFiniteNumber(value.ts_ms) && value.ts_ms >= 0 &&
    (value.wheel_speed_mph === null || (isFiniteNumber(value.wheel_speed_mph) && value.wheel_speed_mph >= 0)) &&
    (value.motor_vm_v === null || (isFiniteNumber(value.motor_vm_v) && value.motor_vm_v >= 0)) &&
    (value.battery_percent === null || (isFiniteNumber(value.battery_percent) && value.battery_percent >= 0 && value.battery_percent <= 100)) &&
    Object.entries(optionalFields).every(([key, validate]) => value[key] === undefined || validate(value[key]))
  );
}

export function parseTelemetryV1Line(line: string): TelemetryV1 | null {
  try {
    const packet: unknown = JSON.parse(line.trim());
    if (!isObjectRecord(packet)) return null;
    // Invalid control/status fields must not silently become an apparently healthy link.
    for (const [key, validate] of Object.entries(optionalFields)) {
      if ((key.startsWith('motor_') || key.startsWith('reset_') || key.startsWith('throttle_') || key.startsWith('esp_')) && key in packet && !validate(packet[key])) return null;
    }
    // Unavailable auxiliary sensors must not block the motor and battery readings.
    for (const [key, validate] of Object.entries(optionalFields)) {
      if (key in packet && !validate(packet[key])) delete packet[key];
    }
    return isTelemetryV1(packet) ? packet : null;
  } catch {
    return null;
  }
}
