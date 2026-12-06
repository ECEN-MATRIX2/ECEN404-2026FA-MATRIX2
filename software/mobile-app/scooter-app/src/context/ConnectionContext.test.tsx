import { act } from 'react';
import { Buffer } from 'buffer';
import { ConnectionProvider, useConnectedSeconds, useConnection } from './ConnectionContext';
import { TelemetryProvider } from './TelemetryContext';
import { motorV43, recoverySuccess } from '../comms/__fixtures__/motorV43';
const { create } = require('react-test-renderer');

let mockScan: (error: unknown, device: any) => Promise<void>;
let mockNotify: (error: unknown, characteristic: any) => void;
let mockDisconnect: () => void;
const mockWrite = jest.fn().mockResolvedValue(undefined);
const mockWriteWithoutResponse = jest.fn().mockResolvedValue(undefined);
const mockCancelTransaction = jest.fn().mockResolvedValue(undefined);
const mockCapture = jest.fn();
const mockDevice: any = {
  id: 'scooter', name: 'ESP32_MATRIX2', rssi: -40,
  connect: jest.fn(), discoverAllServicesAndCharacteristics: jest.fn().mockResolvedValue(undefined),
  characteristicsForService: jest.fn().mockResolvedValue([{ uuid: '6E400002-B5A3-F393-E0A9-E50E24DCCA9E', isWritableWithoutResponse: true, isWritableWithResponse: true }]),
  monitorCharacteristicForService: jest.fn((_service, _char, callback) => { mockNotify = callback; return { remove: jest.fn() }; }),
  onDisconnected: jest.fn(callback => { mockDisconnect = callback; return { remove: jest.fn() }; }),
  writeCharacteristicWithoutResponseForService: mockWriteWithoutResponse,
  writeCharacteristicWithResponseForService: mockWrite,
  cancelConnection: jest.fn().mockResolvedValue(undefined),
};
jest.mock('react-native-ble-plx', () => ({ BleManager: jest.fn(() => ({
  cancelTransaction: mockCancelTransaction,
  connectToDevice: jest.fn(async () => mockDevice),
  state: jest.fn().mockResolvedValue('PoweredOn'), stopDeviceScan: jest.fn(), destroy: jest.fn(),
  startDeviceScan: jest.fn((_services, _options, callback) => { mockScan = callback; }),
  requestMTUForDevice: jest.fn().mockResolvedValue(undefined),
})) }));
jest.mock('./RideSessionContext', () => ({ useRideSession: () => ({ captureTelemetryForRide: mockCapture }) }));
jest.mock('../lib/cache', () => ({ getLastScooterId: jest.fn().mockResolvedValue(null), saveLastScooterId: jest.fn().mockResolvedValue(undefined) }));

let connection: ReturnType<typeof useConnection>;
function Probe() { connection = useConnection(); return null; }
let connectedSeconds = 0;
function DurationProbe() { connectedSeconds = useConnectedSeconds(); return null; }
const packet = { ts_ms: 1000, wheel_speed_mph: null, battery_percent: null, motor_vm_v: 0.5,
  brake_active: null, motor_link_ok: true, motor_rx_age_ms: 0, esp_revision: '4.2',
  reset_request_id: 3, reset_state: 'refused', reset_result: 4, motor_state: 'WAIT_IDLE' };
function notify(line: string) {
  const bytes = Buffer.from(line);
  for (let i = 0; i < bytes.length; i += 20) mockNotify(null, { value: bytes.subarray(i, i + 20).toString('base64') });
}
let root: ReturnType<typeof create>;
beforeEach(async () => {
  jest.useFakeTimers();
  mockWrite.mockReset().mockResolvedValue(undefined);
  mockWriteWithoutResponse.mockReset().mockResolvedValue(undefined);
  mockCancelTransaction.mockClear();
  mockDevice.cancelConnection.mockReset().mockResolvedValue(undefined);
  mockCapture.mockClear();
  mockDevice.connect.mockResolvedValue(mockDevice);
  await act(async () => { root = create(<TelemetryProvider><ConnectionProvider><Probe /><DurationProbe /></ConnectionProvider></TelemetryProvider>); });
  await act(async () => { await connection.connect(); });
  await act(async () => { await mockScan(null, mockDevice); });
});
afterEach(() => { act(() => root.unmount()); jest.useRealTimers(); });

test('real notification route waits for LF, handles null brake, and only a deliberate clear writes', async () => {
  act(() => notify(JSON.stringify(packet)));
  expect(mockCapture).not.toHaveBeenCalled();
  act(() => notify('\n'));
  expect(mockCapture).toHaveBeenCalledWith(packet);
  expect(connection.latestBrakeActive).toBeNull();
  expect(mockWrite).not.toHaveBeenCalled();
  await act(async () => { await Promise.all([connection.clearMotorFault(), connection.clearMotorFault()]); });
  const sent = Buffer.concat(mockWrite.mock.calls.map(call => Buffer.from(call[2], 'base64'))).toString();
  expect(sent).toBe('{"cmd":"motor_clear_fault"}\n');
  expect(mockWrite).toHaveBeenCalledTimes(2);
  act(() => notify('{"reset_queued":true}\n'));
  expect(connection.faultClearStatus.pending).toBe(true);
  act(() => notify(JSON.stringify({ ...packet, ts_ms: 2000, reset_request_id: 4, reset_state: 'cleared' }) + '\n'));
  expect(connection.faultClearStatus.message).toBe('Fault cleared; motor stopped');
  expect(mockWrite).toHaveBeenCalledTimes(2);
});

test('holding a displayed reading never extends motor-command freshness', async () => {
  act(() => notify(JSON.stringify(packet) + '\n'));
  act(() => jest.advanceTimersByTime(1500));
  expect(connection.latestTelemetry?.motor_vm_v).toBe(packet.motor_vm_v);
  await act(async () => { await connection.clearMotorFault(); });
  expect(mockWrite).not.toHaveBeenCalled();
  expect(mockWriteWithoutResponse).not.toHaveBeenCalled();
  expect(connection.faultClearStatus.message).toContain('Wait for a live motor link');
});

test('connection duration does not broadcast a screen refresh each second', () => {
  act(() => notify(JSON.stringify({ ...packet, motor_link_ok: false }) + '\n'));
  const before = connection;
  act(() => jest.advanceTimersByTime(2000));
  expect(connection).toBe(before);
  expect(connectedSeconds).toBe(2);
});

test('MCU SOC is retained on the notification, display and ride-capture paths', () => {
  const soc = { ...packet, battery_percent: 73.25, battery_estimate_demo: false, motor_simulated: false };
  act(() => notify(JSON.stringify(soc) + '\n'));
  expect(connection.latestTelemetry).toMatchObject({ battery_percent: 73.25, battery_estimate_demo: false });
  expect(mockCapture).toHaveBeenCalledWith(soc);
  act(() => notify(JSON.stringify({ ...soc, ts_ms: 2000, battery_percent: null }) + '\n'));
  expect(connection.latestTelemetry?.battery_percent).toBeNull();
});

test('passive faults, pending operations and reconnects never start or adopt an app motor action', async () => {
  for (let index = 0; index < 8; index++) {
    act(() => notify(JSON.stringify({ ...motorV43, ts_ms: 10000 + index * 1000,
      motor_fault_code: 1, motor_state: 'FAULT', reset_state: 'pending',
      motor_operation_kind: 'clear_and_enable', motor_operation_state: 'pending', motor_operation_pending: true,
    }) + '\n'));
    act(() => jest.advanceTimersByTime(1000));
    expect(connection.faultClearStatus).toMatchObject({ pending: false, message: '' });
    expect(connection.faultClearStatus.uncertain).not.toBe(true);
  }
  await act(async () => { await connection.recoverConnection(); await mockScan(null, mockDevice); });
  act(() => notify(JSON.stringify({ ...motorV43, reset_state: 'pending', motor_operation_pending: true }) + '\n'));
  act(() => jest.advanceTimersByTime(20000));
  expect(connection.faultClearStatus.pending).toBe(false);
  expect(mockWrite).not.toHaveBeenCalled();
  expect(mockWriteWithoutResponse).not.toHaveBeenCalled();
});

test('disconnect cancels a pending clear and reconnect never replays it', async () => {
  act(() => notify(JSON.stringify(packet) + '\n'));
  await act(async () => { await connection.clearMotorFault(); });
  act(() => mockDisconnect());
  expect(connection.faultClearStatus.pending).toBe(false);
  expect(connection.faultClearStatus.message).toContain('cancelled');
  await act(async () => { await connection.connect(); });
  await act(async () => { await mockScan(null, mockDevice); });
  act(() => notify(JSON.stringify({ ...packet, reset_request_id: 4, reset_state: 'cleared' }) + '\n'));
  expect(connection.faultClearStatus.message).toContain('cancelled');
  expect(mockWrite).toHaveBeenCalledTimes(2);
});

test('no response exits pending after 15 seconds without sending another command', async () => {
  act(() => notify(JSON.stringify(packet) + '\n'));
  await act(async () => { await connection.clearMotorFault(); });
  act(() => jest.advanceTimersByTime(15000));
  expect(connection.faultClearStatus).toMatchObject({ pending: false, uncertain: true });
  await act(async () => { await connection.clearMotorFault(); });
  expect(mockWrite).toHaveBeenCalledTimes(2);
  act(() => notify(JSON.stringify({ ...packet, ts_ms: 16000, reset_request_id: 4, reset_state: 'cleared' }) + '\n'));
  expect(connection.faultClearStatus).toMatchObject({ pending: false, message: 'Fault cleared; motor stopped' });
  expect(connection.faultClearStatus.uncertain).not.toBe(true);
});

test('prefers acknowledged BLE writes and preserves native error details without fallback', async () => {
  act(() => notify(JSON.stringify(packet) + '\n'));
  mockWrite.mockRejectedValueOnce({ message: 'Write not permitted', errorCode: 401, attErrorCode: 3, reason: 'GATT failure' });
  await act(async () => { await connection.clearMotorFault(); });
  expect(mockWrite).toHaveBeenCalledTimes(1);
  expect(mockWriteWithoutResponse).not.toHaveBeenCalled();
  expect(connection.faultClearStatus.message).toContain('Fragment 1, with response');
  expect(connection.faultClearStatus.message).toContain('Write not permitted');
  expect(connection.faultClearStatus.message).toContain('attErrorCode: 3');
  expect(connection.faultClearStatus).toMatchObject({ pending: false, uncertain: true });
});

test('hung native write times out, is cancelled, and never sends the next fragment', async () => {
  act(() => notify(JSON.stringify(packet) + '\n'));
  mockWrite.mockImplementationOnce(() => new Promise(() => {}));
  let sending!: Promise<void>;
  await act(async () => { sending = connection.clearMotorFault(); });
  await act(async () => { await jest.advanceTimersByTimeAsync(4000); await sending; });
  expect(connection.faultClearStatus.message).toContain('BLE write timed out');
  expect(mockWrite).toHaveBeenCalledTimes(1);
  expect(mockWriteWithoutResponse).not.toHaveBeenCalled();
  expect(mockCancelTransaction).toHaveBeenCalled();
});

test('hung native disconnect ends recovery with an actionable error after four seconds', async () => {
  const oldNotify = mockNotify;
  mockDevice.cancelConnection.mockImplementationOnce(() => new Promise(() => {}));
  let outcome!: Promise<string>;
  await act(async () => {
    outcome = connection.recoverConnection().then(() => 'success', error => error.message);
  });
  expect(connection.connectionState).toBe('disconnected');
  await act(async () => { await jest.advanceTimersByTimeAsync(4000); });
  expect(await outcome).toContain('Toggle phone Bluetooth off and on');
  // A delayed old subscription must not resurrect readings after cleanup.
  act(() => oldNotify(null, { value: Buffer.from(JSON.stringify(packet) + '\n').toString('base64') }));
  expect(connection.latestTelemetry).toBeNull();
  expect(mockWrite).not.toHaveBeenCalled();
});

test('recovery starts a new connection and never resends the fault-clear command', async () => {
  act(() => notify(JSON.stringify(packet) + '\n'));
  mockWrite.mockRejectedValueOnce(new Error('GATT failure'));
  await act(async () => { await connection.clearMotorFault(); });
  const oldDisconnect = mockDisconnect;
  await act(async () => { await connection.recoverConnection(); });
  expect(connection.connectionState).toBe('connecting');
  await act(async () => { await mockScan(null, mockDevice); });
  expect(connection.connectionState).toBe('connected');
  act(() => oldDisconnect());
  expect(connection.connectionState).toBe('connected');
  expect(mockWrite).toHaveBeenCalledTimes(1);
});

test('uses unacknowledged writes only when that is the advertised capability', async () => {
  mockDevice.characteristicsForService.mockResolvedValueOnce([{ uuid: '6E400002-B5A3-F393-E0A9-E50E24DCCA9E', isWritableWithoutResponse: true, isWritableWithResponse: false }]);
  await act(async () => { await connection.recoverConnection(); });
  await act(async () => { await mockScan(null, mockDevice); });
  act(() => notify(JSON.stringify(packet) + '\n'));
  await act(async () => { await connection.clearMotorFault(); });
  expect(mockWrite).not.toHaveBeenCalled();
  expect(mockWriteWithoutResponse).toHaveBeenCalledTimes(2);
  const sent = Buffer.concat(mockWriteWithoutResponse.mock.calls.map(call => Buffer.from(call[2], 'base64'))).toString();
  expect(sent).toBe('{"cmd":"motor_clear_fault"}\n');
  expect(connection.faultClearStatus.pending).toBe(true);
});

test('combined action sends once, waits through clear success, then confirms MCU enable', async () => {
  act(() => notify(JSON.stringify(motorV43) + '\n'));
  await act(async () => { await Promise.all([connection.clearFaultAndEnable(), connection.clearFaultAndEnable()]); });
  const sent = () => Buffer.concat(mockWrite.mock.calls.map(call => Buffer.from(call[2], 'base64'))).toString();
  expect(sent()).toBe('{"cmd":"motor_clear_fault_and_enable"}\n');
  act(() => notify('{"reset_queued":true}\n'));
  act(() => notify(JSON.stringify({ ...recoverySuccess, motor_operation_pending: true, motor_operation_state: 'pending', motor_enable_result: null, motor_throttle_enabled: false }) + '\n'));
  expect(connection.faultClearStatus).toMatchObject({ pending: true, stage: 'enable' });
  act(() => notify(JSON.stringify(recoverySuccess) + '\n'));
  expect(connection.faultClearStatus).toMatchObject({ pending: false, uncertain: false });
  expect(connection.faultClearStatus.message).toContain('throttle armed');
  expect(sent()).toBe('{"cmd":"motor_clear_fault_and_enable"}\n');
});

test('combined action timeout sends one STATUS query and no automatic motion action', async () => {
  act(() => notify(JSON.stringify(motorV43) + '\n'));
  await act(async () => { await connection.clearFaultAndEnable(); });
  await act(async () => { await jest.advanceTimersByTimeAsync(6000); });
  expect(connection.faultClearStatus).toMatchObject({ pending: false, uncertain: true });
  await act(async () => { await jest.advanceTimersByTimeAsync(10000); });
  const sent = Buffer.concat(mockWrite.mock.calls.map(call => Buffer.from(call[2], 'base64'))).toString();
  expect(sent).toBe('{"cmd":"motor_clear_fault_and_enable"}\nSTATUS?\n');
});

test('combined action disconnect cancels and reconnect does not replay it', async () => {
  act(() => notify(JSON.stringify(motorV43) + '\n'));
  await act(async () => { await connection.clearFaultAndEnable(); });
  act(() => mockDisconnect());
  expect(connection.faultClearStatus.message).toContain('cancellation is not STOP');
  await act(async () => { await connection.connect(); });
  await act(async () => { await mockScan(null, mockDevice); });
  act(() => notify(JSON.stringify(recoverySuccess) + '\n'));
  expect(connection.faultClearStatus.message).toContain('cancelled by disconnect');
  expect(mockWrite).toHaveBeenCalledTimes(2);
});

test('new action cannot be sent to legacy firmware; clear-only command remains unchanged', async () => {
  act(() => notify(JSON.stringify(packet) + '\n'));
  await act(async () => { await connection.clearFaultAndEnable(); });
  expect(mockWrite).not.toHaveBeenCalled();
  await act(async () => { await connection.clearMotorFault(); });
  const sent = Buffer.concat(mockWrite.mock.calls.map(call => Buffer.from(call[2], 'base64'))).toString();
  expect(sent).toBe('{"cmd":"motor_clear_fault"}\n');
});
