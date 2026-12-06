import { buildRideFaultTimeline, type RecordedRidePacket } from './rideFaults';
import { motorV43 } from '../comms/__fixtures__/motorV43';
import type { TelemetryV1 } from './telemetryValidation';

const start = Date.parse('2026-11-12T20:00:00Z');
function row(sequence: number, extra: Partial<TelemetryV1> = {}, elapsed = sequence * 1000): RecordedRidePacket {
  return { sequence, received_at: new Date(start + elapsed).toISOString(),
    payload: { ...motorV43, ts_ms: sequence * 1000, ...extra } };
}

test('records both fault sources, suppresses repeated packets, and timestamps explicit clears', () => {
  const rows = [row(0), row(1, { motor_fault_code: 14 }), row(2, { motor_fault_code: 14 }),
    row(3, { motor_fault_code: 14, throttle_fault_code: 2 }), row(4)];
  const result = buildRideFaultTimeline(rows);
  expect(result.faultCount).toBe(2);
  expect(result.events.map(event => event.title)).toEqual(['Motor fault 14', 'Throttle fault 2', 'Motor fault 14 cleared', 'Throttle fault 2 cleared']);
  expect(result.events[0]).toMatchObject({ at: rows[1].received_at, detail: expect.stringContaining('Gate-driver configuration') });
  expect(result.events[1].detail).toContain('Throttle samples stale');
  expect(result.events[2].at).toBe(rows[4].received_at);
  expect(result.activeAtEnd).toEqual([]);
});

test('a fault present at the first reading is not assigned an earlier onset or false clear', () => {
  const result = buildRideFaultTimeline([row(0, { motor_fault_code: 1 }), row(1, { motor_fault_code: 1 })]);
  expect(result.events).toHaveLength(1);
  expect(result.events[0].detail).toContain('Present when fresh fault feedback became available');
  expect(result.activeAtEnd).toEqual(['Motor fault 1']);
});

test('fault code changes and recurrence after a real clear remain separate reports', () => {
  const result = buildRideFaultTimeline([row(0, { motor_fault_code: 1 }), row(1, { motor_fault_code: 14 }), row(2), row(3, { motor_fault_code: 1 })]);
  expect(result.faultCount).toBe(3);
  expect(result.events[1].detail).toContain('Replaced motor fault 1');
});

test.each(['stale', 'null', 'receive gap', 'missing packet', 'reboot'])('%s never becomes a fake fault-clear event', condition => {
  const a = row(0, { motor_fault_code: 1 });
  let b = row(1);
  if (condition === 'stale') b = row(1, { motor_link_ok: false });
  if (condition === 'null') b = row(1, { motor_fault_code: null, motor_fault: null, throttle_fault_code: null });
  if (condition === 'receive gap') b = row(1, {}, 5000);
  if (condition === 'missing packet') b = row(2);
  if (condition === 'reboot') b = row(1, { esp_boot_id: motorV43.esp_boot_id! + 1 });
  const result = buildRideFaultTimeline([a, b]);
  expect(result.incomplete).toBe(true);
  expect(result.events.some(event => event.kind === 'gap')).toBe(true);
  expect(result.events.some(event => event.kind === 'cleared')).toBe(false);
});

test('old latched history is excluded, but a newly reported transient between samples is retained', () => {
  const old = { last_motor_fault_code: 6, last_throttle_fault_code: 0, last_fault_esp_ms: 100 };
  const result = buildRideFaultTimeline([row(1, old), row(2, { ...old, last_fault_esp_ms: 1500 })]);
  expect(result.faultCount).toBe(1);
  expect(result.events[0]).toMatchObject({ title: 'Motor fault 6 reported between samples', estimated: true, at: new Date(start + 1500).toISOString() });
  expect(result.events[0].detail).toContain('Exact start and clear times were not sampled');
  expect(buildRideFaultTimeline([row(1, old), row(2, old)]).events).toEqual([]);
});

test('no-data recordings stay distinct from explicitly healthy recordings', () => {
  expect(buildRideFaultTimeline([]).hasFaultData).toBe(false);
  expect(buildRideFaultTimeline([row(0)])).toMatchObject({ hasFaultData: true, faultCount: 0, incomplete: false });
});

test('a FAULT state without a code is visible and does not turn missing data into a clear', () => {
  const result = buildRideFaultTimeline([row(0, { motor_state: 'FAULT', motor_fault_code: null, motor_fault: null, throttle_fault_code: null }), row(1, { motor_link_ok: false })]);
  expect(result.events[0].title).toBe('Controller reported a fault');
  expect(result.events.some(event => event.kind === 'cleared')).toBe(false);
});

test('packet ordering and receipt time are used despite device resets and invalid timestamps', () => {
  const first = row(0, { motor_fault_code: 1, ts_ms: 5000 });
  const next = { ...row(1, { motor_fault_code: 14, ts_ms: 1000 }), received_at: 'invalid' };
  const result = buildRideFaultTimeline([next, first]);
  expect(result.events[0].at).toBe(first.received_at);
  expect(result.events.at(-1)?.at).toBeNull();
  expect(result.incomplete).toBe(true);
});

test('unknown future fault codes retain their number and updated controller reason', () => {
  const result = buildRideFaultTimeline([row(0, { motor_fault_code: 99, motor_error_reason: 'New controller fault' }), row(1, { motor_fault_code: 99, motor_error_reason: 'Additional detail' })]);
  expect(result.events[0].title).toBe('Motor fault 99');
  expect(result.events[1].detail).toBe('Additional detail');
});
