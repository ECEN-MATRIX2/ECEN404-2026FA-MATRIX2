import { summarizeRide } from './rideSummary';
import type { TelemetryV1 } from './telemetryValidation';

const packet = (speed: number, battery: number, ts = 0): TelemetryV1 => ({
  ts_ms: ts, wheel_speed_mph: speed, battery_percent: battery, motor_vm_v: 36,
});

test('computes average, extrema, and battery endpoints including stopped readings', () => {
  expect(summarizeRide([packet(0, 80), packet(10, 75), packet(20, 70)])).toEqual({
    packet_count: 3, avg_speed_mph: 10, min_speed_mph: 0, max_speed_mph: 20,
    avg_battery_percent: 75, min_battery_percent: 70, max_battery_percent: 80,
    start_battery_percent: 80, end_battery_percent: 70, battery_is_estimated: false,
  });
});
test('empty rides represent missing measurements as null', () => {
  expect(summarizeRide([])).toMatchObject({ packet_count: 0, avg_speed_mph: null, min_battery_percent: null });
});
test('single sample and device clock resets preserve receipt ordering', () => {
  expect(summarizeRide([packet(12, 60, 1000), { ...packet(6, 55, 0), battery_estimate_demo: true }])).toMatchObject({
    avg_speed_mph: 9, start_battery_percent: 60, end_battery_percent: 55, battery_is_estimated: true,
  });
  expect(summarizeRide([packet(12, 60)])).toMatchObject({ avg_speed_mph: 12, min_speed_mph: 12, max_speed_mph: 12 });
});
test('invalid sensor readings do not corrupt aggregates', () => {
  expect(summarizeRide([packet(NaN, 40), packet(10, 101), packet(8, 70)])).toMatchObject({ packet_count: 1, avg_speed_mph: 8 });
});

test('null and stale readings are excluded independently rather than counted as zero', () => {
  expect(summarizeRide([
    packet(10, 50),
    { ...packet(0, 0), wheel_speed_mph: null, battery_percent: null },
    { ...packet(20, 70), battery_percent: null },
    { ...packet(99, 99), motor_link_ok: false },
  ])).toMatchObject({ packet_count: 4, avg_speed_mph: 15, min_speed_mph: 10, avg_battery_percent: 50, end_battery_percent: null });
});
