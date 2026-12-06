import { act } from 'react';
import { TelemetryProvider, useTelemetry } from './TelemetryContext';
import type { TelemetryV1 } from '../lib/telemetryValidation';
const { create } = require('react-test-renderer');
const mockCapture = jest.fn();
jest.mock('./RideSessionContext', () => ({ useRideSession: () => ({ captureTelemetryForRide: mockCapture }) }));

const sample: TelemetryV1 = { ts_ms: 1000, wheel_speed_mph: 10, motor_vm_v: 36, battery_percent: 50,
  motor_link_ok: true, motor_rx_age_ms: 0, esp_revision: '4.2', motor_state: 'DRIVING',
  motor_fault_code: 0, throttle_fault_code: 0, brake_active: null,
  last_motor_fault_code: 7, last_throttle_fault_code: 2, last_fault_esp_ms: 500,
  gnss_fix: true, lat: 30, lng: -97 };
let state: ReturnType<typeof useTelemetry>['telemetryState'];
function Probe() { state = useTelemetry().telemetryState; return null; }
let root: ReturnType<typeof create>;
beforeEach(() => {
  jest.useFakeTimers();
  mockCapture.mockClear();
  act(() => { root = create(<TelemetryProvider><Probe /></TelemetryProvider>); });
  act(() => state.setConnectionState('connected'));
});
afterEach(() => { act(() => root.unmount()); jest.useRealTimers(); });

test('holds a valid displayed sample between packets while motor actions expire strictly', () => {
  act(() => state.applyTelemetryPacket(sample));
  expect(state.latest?.wheel_speed_mph).toBe(10);
  act(() => jest.advanceTimersByTime(1250));
  expect(state.latest).toMatchObject({ wheel_speed_mph: 10, battery_percent: 50, motor_state: 'DRIVING', lat: 30 });
  expect(state.isStale).toBe(false);
  expect(state.motorAvailable).toBe(false);
  expect(state.lastMotorFault).toMatchObject({ motorCode: 7, throttleCode: 2, espMs: 500 });
  expect(state.activeAlerts).not.toContain('Brake active');
  expect(mockCapture).toHaveBeenCalledWith(sample);
});

test('one to two second packet spacing never blanks valid readings, but actual loss does', () => {
  for (let index = 0; index < 5; index++) {
    act(() => state.applyTelemetryPacket({ ...sample, ts_ms: index * 1750, motor_rx_age_ms: 300 }));
    for (let tick = 0; tick < 7; tick++) {
      act(() => jest.advanceTimersByTime(250));
      expect(state.latest?.wheel_speed_mph).toBe(10);
      expect(state.isTelemetryLost).toBe(false);
      expect(state.isStale).toBe(false);
    }
    expect(state.motorAvailable).toBe(false);
  }
  act(() => jest.advanceTimersByTime(1250));
  expect(state.isTelemetryLost).toBe(true);
  expect(state.latest?.wheel_speed_mph).toBeNull();
});

test('a packet reporting an expired UART link clears the displayed motor values immediately', () => {
  act(() => state.applyTelemetryPacket(sample));
  act(() => state.applyTelemetryPacket({ ...sample, motor_rx_age_ms: 1001 }));
  expect(state.isStale).toBe(true);
  expect(state.latest?.wheel_speed_mph).toBeNull();
  expect(state.motorAvailable).toBe(false);
});

test('freshness polling does not broadcast unchanged state', () => {
  act(() => state.applyTelemetryPacket(sample));
  const before = state;
  act(() => jest.advanceTimersByTime(750));
  expect(state).toBe(before);
});
test('BLE receive timeout, disconnect and reconnect do not resurrect old readings', () => {
  act(() => state.applyTelemetryPacket(sample));
  act(() => jest.advanceTimersByTime(3000));
  expect(state.isTelemetryLost).toBe(true);
  act(() => state.markDisconnected());
  expect(state.latest).toBeNull();
  expect(state.lastMotorFault?.espMs).toBe(500);
  act(() => state.setConnectionState('connected'));
  expect(state.latest).toBeNull();
  expect(state.motorAvailable).toBe(false);
  act(() => state.applyTelemetryPacket({ ...sample, ts_ms: 4000 }));
  expect(state.latest?.wheel_speed_mph).toBe(10);
});
test('fresh ESP packets with a lost motor link never show stale motor values', () => {
  act(() => state.applyTelemetryPacket({ ...sample, motor_link_ok: false }));
  expect(state.latest?.battery_percent).toBeNull();
  expect(state.motorAvailable).toBe(false);
  expect(state.isTelemetryLost).toBe(false);
  expect(state.linkHealthMessage).toBe('Motor data unavailable');
  expect(state.activeAlerts).toContain('Motor data unavailable');
});

test('a connection that never receives telemetry also times out', () => {
  act(() => jest.advanceTimersByTime(3000));
  expect(state.isTelemetryLost).toBe(true);
  expect(state.motorAvailable).toBe(false);
});
