import { Buffer } from 'buffer';
import { CLEAR_FAULT_COMMAND, FaultClearController, liveMotorPacket, motorErrorText, motorLinkFresh, parseResetQueueReply, RESET_RESULTS } from './motorProtocol';
import { parseTelemetryV1Line, type TelemetryV1 } from './telemetryValidation';
import { createBleLineBuffer } from './bleTelemetryBuffer';
import { writeBleCommand } from './writeBleCommand';

export const v42: TelemetryV1 = {
  ts_ms: 5000, wheel_speed_mph: 0, battery_percent: 0, motor_vm_v: 0.5,
  motor_link_ok: true, motor_rx_age_ms: 10, motor_fw_protocol: 'NIU2', esp_revision: '4.2',
  motor_fault: 7, motor_fault_code: 7, throttle_fault_code: 2, motor_error_reason: 'Motor fault and throttle fault',
  motor_state: 'FAULT', brake_active: null, motor_running: false, motor_charging: false,
  motor_phase_a: 0, motor_bus_est_a: null, battery_estimate_demo: true,
  motor_simulated: false, motor_tx_open_drain: true, fault_vm_v: null, fault_phase_a: null,
  last_motor_fault_code: 7, last_throttle_fault_code: 2, last_fault_esp_ms: 4000,
  reset_request_id: 4, reset_state: 'refused', reset_result: 4, reset_reason: 'idle qualification not ready', reset_attempts: 1,
  gnss_fix: true, lat: 30, lng: -97, gnss_speed_kph: 0, sats: 8, hdop: 1,
};

test('v4.2 fields and unavailable core readings survive validation', () => {
  const sample = { ...v42, wheel_speed_mph: null, battery_percent: null, motor_vm_v: null };
  expect(parseTelemetryV1Line(JSON.stringify(sample))).toEqual(sample);
  expect(parseTelemetryV1Line(JSON.stringify({ ...v42, motor_link_ok: 'true' }))).toBeNull();
});

test('20-byte notifications reassemble LF lines, including UTF-8, queue replies and GNSS', () => {
  const sample = { ...v42, motor_error_reason: 'Fault: \u00e9; {quoted}' };
  const lines = [JSON.stringify(sample), '{"reset_queued":true}', JSON.stringify({ ...sample, ts_ms: 6000 })];
  const bytes = Buffer.from(lines.join('\n') + '\n');
  const parser = createBleLineBuffer();
  const received: string[] = [];
  for (let i = 0; i < bytes.length; i += 20) {
    received.push(...parser.consumeBleChunk(bytes.subarray(i, i + 20).toString('latin1')).map(line => Buffer.from(line, 'latin1').toString('utf8')));
  }
  expect(received).toEqual(lines);
  expect(parseTelemetryV1Line(received[0])).toEqual(sample);
  expect(parseResetQueueReply(received[1])).toEqual({ reset_queued: true });
});

test('disconnect discards partial lines; oversize data cannot become a packet tail', () => {
  const parser = createBleLineBuffer();
  parser.consumeBleChunk('{"ts_ms":');
  parser.resetBuffer();
  expect(parser.consumeBleChunk(JSON.stringify(v42) + '\n')).toEqual([JSON.stringify(v42)]);
  expect(parser.consumeBleChunk('x'.repeat(17000) + JSON.stringify(v42) + '\n')).toEqual([]);
  expect(parser.consumeBleChunk(JSON.stringify(v42) + '\n')).toHaveLength(1);
});

test('UART age, false link, and BLE silence mask motor values without removing GNSS or last fault', () => {
  expect(motorLinkFresh(v42, 990)).toBe(true);
  expect(motorLinkFresh(v42, 991)).toBe(false);
  expect(motorLinkFresh({ ...v42, motor_rx_age_ms: 1001 })).toBe(false);
  expect(motorLinkFresh({ ...v42, motor_link_ok: false })).toBe(false);
  expect(motorLinkFresh({ ...v42, motor_rx_age_ms: null })).toBe(false);
  expect(motorLinkFresh({ ...v42, esp_revision: 'older', motor_rx_age_ms: undefined }, 3000)).toBe(false);
  expect(liveMotorPacket(v42, false)).toMatchObject({ wheel_speed_mph: null, battery_percent: null, motor_error_reason: null, motor_state: null, lat: 30, last_motor_fault_code: 7 });
});

test('both fault sources, legacy motor fault, and WAIT_TORQUE have distinct displays', () => {
  expect(motorErrorText(v42)).toContain('Motor 7; Throttle 2');
  expect(motorErrorText({ ...v42, motor_fault_code: undefined })).toContain('Motor 7');
  expect(motorErrorText({ ...v42, motor_state: 'WAIT_TORQUE', motor_fault_code: 0, throttle_fault_code: 0 })).toContain('Increase throttle or return to idle');
  expect(motorErrorText({ ...v42, motor_link_ok: false })).toBe('Unknown');
});

function started() {
  const controller = new FaultClearController();
  expect(controller.begin(v42, 1000, true)).toBe(true);
  return controller;
}
test('queue acceptance is not success; baseline terminal status is ignored; duplicate taps blocked', () => {
  const controller = started();
  controller.queue({ reset_queued: true });
  expect(controller.status.pending).toBe(true);
  expect(controller.begin(v42, 1001, true)).toBe(false);
  controller.observe({ ...v42, reset_state: 'cleared' });
  expect(controller.status.pending).toBe(true);
  controller.observe({ ...v42, reset_request_id: 5, reset_state: 'pending' });
  expect(controller.status).toMatchObject({ pending: true, requestId: 5 });
});

test.each(['cleared', 'refused', 'unacknowledged', 'cancelled_motor_reboot', 'cancelled', 'link_unavailable', 'request_id_exhausted', 'uart_tx_failed'])('new request terminal state %s completes the action', state => {
  const controller = started();
  controller.observe({ ...v42, reset_request_id: 5, reset_state: state });
  expect(controller.status.pending).toBe(false);
  if (state === 'cleared') expect(controller.status.message).toBe('Fault cleared; motor stopped');
  if (state === 'refused') expect(controller.status.message).toContain(v42.reset_reason);
  if (state === 'unacknowledged') expect(controller.status.message).toBe('No acknowledgement - state unknown');
});
test.each(['link_unavailable', 'pending', 'queue_busy'])('queue rejection %s is shown', reason => {
  const controller = started();
  controller.queue(parseResetQueueReply(JSON.stringify({ reset_queued: false, reason }))!);
  expect(controller.status).toMatchObject({ pending: false, message: `Clear fault rejected: ${reason}` });
});
test('timeouts/write errors remain unknown and locked, and a late MCU acknowledgement can resolve them', () => {
  const controller = started();
  controller.uncertain();
  controller.tick(20000);
  expect(controller.status).toMatchObject({ pending: false, uncertain: true, message: 'No acknowledgement - state unknown' });
  expect(controller.begin(v42, 20001, true)).toBe(false);
  controller.observe({ ...v42, reset_request_id: 5, reset_state: 'cleared' });
  expect(controller.status.pending).toBe(false);
});
test('disconnect/reconnect and ESP reboot cancel without replay or late success', () => {
  const controller = started();
  controller.cancel();
  controller.observe({ ...v42, reset_request_id: 5, reset_state: 'cleared' });
  expect(controller.status.message).toContain('cancelled');
  expect(controller.status.pending).toBe(false);
  const rebooted = started();
  rebooted.observe({ ...v42, ts_ms: 1 });
  expect(rebooted.status.pending).toBe(false);
  expect(rebooted.status.message).toContain('reboot');
});
test.each([0, 1, 2, 3, 4, 5, 6])('reset result %i has an explicit explanation', code => {
  expect(RESET_RESULTS[code]).toBeTruthy();
});
test('clear writes exactly one LF and never retries a failed fragment', async () => {
  const write = jest.fn().mockResolvedValue(undefined);
  await writeBleCommand(CLEAR_FAULT_COMMAND, write);
  const chunks = write.mock.calls.map(([base64]) => Buffer.from(base64, 'base64'));
  expect(chunks.every(chunk => chunk.length <= 20)).toBe(true);
  expect(Buffer.concat(chunks).toString()).toBe('{"cmd":"motor_clear_fault"}\n');
  write.mockReset().mockRejectedValue(new Error('uncertain'));
  await expect(writeBleCommand(CLEAR_FAULT_COMMAND, write)).rejects.toThrow('uncertain');
  expect(write).toHaveBeenCalledTimes(1);
});

test('timeout leaves pending, ignores repeated pending telemetry, and disconnect releases recovery lock', () => {
  const controller = started();
  controller.observe({ ...v42, reset_request_id: 5, reset_state: 'pending' });
  controller.tick(16000);
  expect(controller.status).toMatchObject({ pending: false, uncertain: true });
  controller.observe({ ...v42, reset_request_id: 5, reset_state: 'pending' });
  expect(controller.status).toMatchObject({ pending: false, uncertain: true });
  expect(controller.begin(v42, 17000, true)).toBe(false);
  controller.cancel();
  expect(controller.status).toMatchObject({ pending: false, uncertain: false });
  expect(controller.begin({ ...v42, reset_request_id: 5, reset_state: 'pending' }, 18000, true)).toBe(false);
  expect(controller.begin({ ...v42, reset_request_id: 5, reset_state: 'unacknowledged' }, 18000, true)).toBe(true);
});

test('a request already pending on the ESP also has a bounded wait', () => {
  const controller = new FaultClearController();
  controller.observe({ ...v42, reset_state: 'pending' }, 1000);
  expect(controller.status.pending).toBe(true);
  controller.tick(16000);
  expect(controller.status).toMatchObject({ pending: false, uncertain: true });
});
