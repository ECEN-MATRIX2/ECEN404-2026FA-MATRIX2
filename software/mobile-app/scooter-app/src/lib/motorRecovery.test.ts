import { CLEAR_AND_ENABLE_COMMAND, MotorRecoveryController, supportsMotorRecovery } from './motorRecovery';
import { motorV43, recoverySuccess } from '../comms/__fixtures__/motorV43';
import { liveMotorPacket, motorLinkFresh } from './motorProtocol';
import { parseTelemetryV1Line } from './telemetryValidation';
import { createBleTelemetryBuffer } from './bleTelemetryBuffer';
import { writeBleCommand } from './writeBleCommand';
import { Buffer } from 'buffer';

function started() {
  const controller = new MotorRecoveryController();
  expect(controller.begin(motorV43, 1000, true)).toBe(true);
  return controller;
}
test('v4.3 telemetry reassembles and retains nullable operation fields', () => {
  const parser = createBleTelemetryBuffer();
  const input = JSON.stringify(motorV43) + '\n' + JSON.stringify(recoverySuccess) + '\n';
  const received = [];
  for (let i = 0; i < input.length; i += 20) received.push(...parser.consumeBleChunk(input.slice(i, i + 20)));
  expect(received).toEqual([motorV43, recoverySuccess]);
  expect(parseTelemetryV1Line(JSON.stringify({ ...motorV43, esp_boot_id: '12345' }))).toBeNull();
  expect(parseTelemetryV1Line(JSON.stringify({ ...motorV43, motor_throttle_enabled: 'false' }))).toBeNull();
});
test('old firmware, stale link, simulation, missing capability and active operation block enable', () => {
  for (const packet of [
    { ...motorV43, esp_revision: '4.2' }, { ...motorV43, motor_link_ok: false },
    { ...motorV43, motor_rx_age_ms: 1001 }, { ...motorV43, motor_simulated: true },
    { ...motorV43, motor_throttle_enabled: undefined }, { ...motorV43, motor_operation_pending: true },
  ]) expect(new MotorRecoveryController().begin(packet, 1000, true)).toBe(false);
  expect(new MotorRecoveryController().begin(motorV43, 1000, false)).toBe(false);
  expect(supportsMotorRecovery(motorV43)).toBe(true);
});
test('queue acceptance and clear success never finish the combined action', () => {
  const controller = started();
  controller.queue({ reset_queued: true });
  expect(controller.status.pending).toBe(true);
  expect(controller.begin(motorV43, 1100, true)).toBe(false);
  controller.observe({ ...recoverySuccess, motor_operation_state: 'pending', motor_operation_pending: true,
    motor_enable_result: null, motor_throttle_enabled: false });
  expect(controller.status).toMatchObject({ pending: true, stage: 'enable', requestId: 21 });
  expect(controller.status.message).toContain('waiting for throttle-enable');
  controller.observe(recoverySuccess);
  expect(controller.status).toMatchObject({ pending: false, uncertain: false });
  expect(controller.status.message).toContain('throttle armed');
});
test('historical success with the baseline ID never confirms a new action', () => {
  const controller = new MotorRecoveryController();
  controller.begin(recoverySuccess, 1000, true);
  controller.observe({ ...recoverySuccess, ts_ms: 12000 });
  expect(controller.status.pending).toBe(true);
});
test.each([
  { motor_enable_result: null }, { motor_clear_result: null }, { motor_enable_request_id: 99 },
  { motor_throttle_enabled: false }, { motor_link_ok: false }, { motor_rx_age_ms: 1001 },
])('success requires matching results and fresh enabled state: %j', changes => {
  const controller = started();
  controller.observe({ ...recoverySuccess, ...changes });
  expect(controller.status).toMatchObject({ pending: false, uncertain: true });
});
test.each([2, 3, 4, 5, 6, 8, 9, 10])('enable refusal %i preserves partial clear success and reason', code => {
  const controller = started();
  controller.observe({ ...recoverySuccess, motor_operation_state: 'failed', motor_operation_reason: 'Fault cleared; enable refused',
    motor_enable_result: code, motor_enable_reason: 'Firmware refusal detail', motor_throttle_enabled: false });
  expect(controller.status).toMatchObject({ pending: false, uncertain: false });
  expect(controller.status.message).toContain('Fault cleared; enable refused');
  expect(controller.status.message).toContain('Firmware refusal detail');
});
test('clear-stage failure never reports enabled', () => {
  const controller = started();
  controller.observe({ ...recoverySuccess, motor_operation_stage: 'clear', motor_operation_state: 'failed', motor_operation_reason: 'VM not in 34-38 V startup range',
    motor_clear_result: 5, motor_enable_result: null, motor_enable_reason: null, motor_enable_request_id: null, motor_throttle_enabled: false });
  expect(controller.status.message).toBe('VM not in 34-38 V startup range');
  expect(controller.status.pending).toBe(false);
});
test('unknown enable outcome remains unknown; late cancelled acknowledgement never becomes success', () => {
  const controller = started();
  controller.observe({ ...recoverySuccess, motor_operation_state: 'unknown', motor_operation_reason: 'Fault cleared; enable acknowledgement missing', motor_enable_result: null, motor_throttle_enabled: null });
  expect(controller.status.uncertain).toBe(true);
  controller.observe({ ...recoverySuccess, motor_operation_state: 'cancelled', motor_operation_reason: 'Late enable acknowledgement received' });
  expect(controller.status).toMatchObject({ pending: false, uncertain: false });
  expect(controller.status.message).toContain('Cancellation is not STOP');
});
test('six-second timeout requests only a status query and still accepts matching late evidence', () => {
  const controller = started();
  controller.tick(6999);
  expect(controller.status.pending).toBe(true);
  controller.tick(7000);
  expect(controller.status).toMatchObject({ pending: false, uncertain: true });
  expect(controller.statusQueryNeeded).toBe(true);
  expect(controller.begin(motorV43, 8000, true)).toBe(false);
  controller.observe(recoverySuccess);
  expect(controller.status.uncertain).toBe(false);
});
test.each([
  { esp_boot_id: 98765 }, { ts_ms: 1 }, { motor_operation_id: 1 },
  { motor_operation_kind: 'clear_only' as const },
])('reboot or unrelated operation cancels tracking: %j', changes => {
  const controller = started();
  controller.observe({ ...recoverySuccess, ...changes });
  expect(controller.status.pending).toBe(false);
  expect(controller.status.message).not.toContain('throttle armed');
});
test('disconnect prevents late packets or reconnection from resurrecting an action', () => {
  const controller = started();
  controller.cancel();
  controller.observe(recoverySuccess);
  expect(controller.status.message).toContain('cancelled by disconnect');
  expect(controller.status.pending).toBe(false);
});
test('an explicit motor reboot cancels even before a new operation ID is received', () => {
  const controller = started();
  controller.observe({ ...motorV43, reset_state: 'cancelled_motor_reboot' });
  expect(controller.status.pending).toBe(false);
  expect(controller.status.message).toContain('Motor reboot');
});
test('ESP task rejection before ID allocation is displayed', () => {
  const controller = started();
  controller.queue({ reset_queued: true });
  controller.observe({ ...motorV43, motor_operation_id: 0, motor_operation_kind: 'clear_and_enable', motor_operation_state: 'failed', motor_operation_reason: 'Request IDs exhausted' });
  expect(controller.status.message).toBe('Request IDs exhausted');
});
test.each(['pending', 'link_unavailable', 'queue_busy'])('queue rejection %s never reports success', reason => {
  const controller = started();
  controller.queue({ reset_queued: false, reason });
  expect(controller.status).toMatchObject({ pending: false, uncertain: false });
  expect(controller.status.message).toContain(reason);
});
test('current enable flag is unknown on stale motor link independently of historical success', () => {
  expect(motorLinkFresh(recoverySuccess, 1001)).toBe(false);
  expect(liveMotorPacket(recoverySuccess, false)).toMatchObject({ motor_throttle_enabled: null, motor_operation_state: 'succeeded' });
});
test('new action sends exactly the contracted LF bytes in fragments without a separate enable command', async () => {
  const write = jest.fn().mockResolvedValue(undefined);
  await writeBleCommand(CLEAR_AND_ENABLE_COMMAND, write);
  const chunks = write.mock.calls.map(([encoded]) => Buffer.from(encoded, 'base64'));
  expect(chunks.every(chunk => chunk.length <= 20)).toBe(true);
  expect(Buffer.concat(chunks).toString()).toBe('{"cmd":"motor_clear_fault_and_enable"}\n');
});
