import { RideDetector } from './rideDetection';
import { rideEndpoints, formatRideDuration } from './rideSummary';
import type { TelemetryV1 } from './telemetryValidation';

const packet = (extra: Partial<TelemetryV1> = {}): TelemetryV1 => ({ ts_ms: 0, wheel_speed_mph: 0, motor_vm_v: 36, battery_percent: 80, ...extra });

test('battery voltage and GPS jitter alone do not start a ride', () => {
  const detector = new RideDetector();
  for (let now = 1000; now < 20000; now += 1000) {
    expect(detector.observe(packet({ gnss_fix: true, lat: 30 + (now % 2000) / 1e9, lng: -97 }), now)).toBe(false);
  }
});
test('wheel motion starts after two seconds and a manual stop suppresses until idle', () => {
  const detector = new RideDetector();
  const moving = packet({ wheel_speed_mph: 8 });
  expect(detector.observe(moving, 1000)).toBe(false);
  expect(detector.observe(moving, 3000)).toBe(true);
  detector.suppressed = true;
  expect(detector.observe(moving, 4000)).toBe(false);
  detector.observe(packet(), 5000);
  expect(detector.observe(moving, 6000)).toBe(false);
  expect(detector.observe(moving, 8000)).toBe(true);
});
test('motor activity and GPS speed can independently trigger recording', () => {
  for (const sample of [packet({ motor_running: true }), packet({ gnss_fix: true, lat: 30, lng: -97, gnss_speed_kph: 10 })]) {
    const detector = new RideDetector();
    expect(detector.observe(sample, 1000)).toBe(false);
    expect(detector.observe(sample, 6000)).toBe(true);
  }
});
test('charging and interrupted evidence do not trigger motor recording', () => {
  const detector = new RideDetector();
  const sample = packet({ motor_running: true });
  detector.observe(sample, 1000);
  expect(detector.observe(sample, 20000)).toBe(false);
  expect(detector.observe({ ...sample, motor_charging: true }, 26000)).toBe(false);
});
test('endpoints skip missing fixes and timer uses wall time', () => {
  expect(rideEndpoints([packet(), packet({ gnss_fix: true, lat: 30, lng: -97 }), packet({ lat: 0, lng: 0 }), packet({ gnss_fix: true, lat: 31, lng: -96 })])).toEqual({ start_location: { lat: 30, lng: -97 }, end_location: { lat: 31, lng: -96 } });
  expect(formatRideDuration('2026-10-15T00:00:00Z', '2026-10-15T01:02:03Z')).toBe('01:02:03');
});
