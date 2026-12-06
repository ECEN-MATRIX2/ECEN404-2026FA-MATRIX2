const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { DatabaseSync } = require('node:sqlite');
const ts = require('typescript');

// Run the actual TypeScript database code against SQLite, without native mocks
// swallowing SQL errors or merely asserting query strings.
function fixture() {
  const sqlite = new DatabaseSync(':memory:');
  const db = {
    execSync: sql => sqlite.exec(sql),
    runSync: (sql, params = []) => sqlite.prepare(sql).run(...params),
    getAllSync: (sql, params = []) => sqlite.prepare(sql).all(...params),
    getFirstSync: (sql, params = []) => sqlite.prepare(sql).get(...params) ?? null,
    withTransactionSync(fn) {
      sqlite.exec('BEGIN');
      try { fn(); sqlite.exec('COMMIT'); }
      catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    },
  };
  const modules = new Map();
  function load(relative) {
    const filename = path.resolve(__dirname, '..', relative);
    if (modules.has(filename)) return modules.get(filename).exports;
    const module = { exports: {} };
    modules.set(filename, module);
    const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const localRequire = name => {
      if (name === './database') return { db };
      if (name.startsWith('.')) return load(path.relative(path.resolve(__dirname, '..'), path.resolve(path.dirname(filename), name + '.ts')));
      return require(name);
    };
    vm.runInThisContext(`(function(require,module,exports){${compiled}\n})`, { filename })(localRequire, module, module.exports);
    return module.exports;
  }
  const init = load('src/db/initDatabase.ts');
  const sessions = load('src/db/sessions.ts');
  const queue = load('src/db/cloudRideQueue.ts');
  init.initDatabase();
  queue.initializeCloudRideQueue();
  const account = load('src/db/accountData.ts');
  return { sqlite, db, sessions, queue, init, account };
}
const start = '2026-10-28T05:00:00.000Z';
const end = '2026-10-28T05:01:00.000Z';
function sample(ts_ms, speed = 36) {
  return { ts_ms, pack_voltage_v: 36, pack_current_a: null, board_temp_c: null, board_temp_f: null,
    wheel_speed_kph: speed, wheel_speed_mph: speed / 1.60934, brake_active: false, gnss_fix: false,
    lat: null, lng: null, alt_m: null, gnss_speed_kph: null, sats: null, hdop: null,
    date: '', time_utc: '', charging_state: 'idle', fault_flags: [] };
}
test('database upgrades are repeatable and preserve legacy records without guessing owners', () => {
  const f = fixture();
  try {
    f.db.runSync("INSERT INTO sessions(id,start_time,status) VALUES ('legacy',?,'completed')", [start]);
    f.init.initDatabase(); f.queue.initializeCloudRideQueue();
    assert.equal(f.db.getFirstSync('SELECT count(*) AS n FROM sessions').n, 1);
    assert.equal(f.sessions.getCompletedSessionLogs('alice').length, 0);
    f.queue.queueRide({ id: 'legacy', user_id: 'alice', started_at: start });
    f.queue.initializeCloudRideQueue();
    assert.equal(f.sessions.getCompletedSessionLogs('alice')[0].id, 'legacy');
    assert.equal(f.sessions.getCompletedSessionLogs('bob').length, 0);
  } finally { f.sqlite.close(); }
});
test('diagnostic history and individual samples cannot cross local account boundaries', () => {
  const f = fixture();
  try {
    f.sessions.createSession('ride-a', start, 'alice');
    f.sessions.insertSessionSample('ride-a', sample(0));
    f.sessions.finalizeSession('ride-a', end, f.sessions.computeSessionSummaryFromSamples('ride-a', start, end));
    assert.equal(f.sessions.getCompletedSessionLogs('alice').length, 1);
    assert.equal(f.sessions.getCompletedSessionLogs('bob').length, 0);
    assert.equal(f.sessions.getAllSessionSamples('ride-a', 'alice').length, 1);
    assert.equal(f.sessions.getAllSessionSamples('ride-a', 'bob').length, 0);
    assert.equal(f.sessions.getSessionSamples('ride-a', 'bob').length, 0);
  } finally { f.sqlite.close(); }
});
test('interrupted rides recover at last receipt and restore completed diagnostics', () => {
  const f = fixture();
  try {
    f.sessions.createSession('ride-a', start, 'alice');
    f.queue.queueRide({ id: 'ride-a', user_id: 'alice', started_at: start });
    f.queue.queuePacket('ride-a', 0, { ts_ms: 0 }, end);
    f.queue.recoverInterruptedRides('bob');
    assert.equal(f.queue.pendingRides('alice').length, 0);
    f.queue.recoverInterruptedRides('alice');
    assert.equal(f.queue.pendingRides('alice')[0].ended_at, end);
    assert.equal(f.sessions.getCompletedSessionLogs('alice')[0].end_time, end);
    assert.equal(f.sessions.getCompletedSessionLogs('alice')[0].duration_s, 60);
    f.queue.recoverInterruptedRides('alice');
    assert.equal(f.queue.pendingRides('alice').length, 1);
  } finally { f.sqlite.close(); }
});
test('distance ignores BLE gaps and device resets while retaining packet receipt order', () => {
  const f = fixture();
  try {
    f.sessions.createSession('ride-a', start, 'alice');
    for (const stamp of [100000, 101000, 1000, 2000, 50000]) f.sessions.insertSessionSample('ride-a', sample(stamp));
    const summary = f.sessions.computeSessionSummaryFromSamples('ride-a', start, end);
    assert.ok(Math.abs(summary.total_distance_km - 0.02) < 0.000001);
  } finally { f.sqlite.close(); }
});

test('account cleanup deletes only the confirmed owner and preserves other users and unowned legacy data', () => {
  const f = fixture();
  try {
    for (const owner of ['alice', 'bob']) {
      f.sessions.createSession('ride-' + owner, start, owner);
      f.sessions.insertSessionSample('ride-' + owner, sample(0));
      f.queue.queueRide({ id: 'ride-' + owner, user_id: owner, started_at: start });
      f.queue.queuePacket('ride-' + owner, 0, { ts_ms: 0 }, start);
    }
    f.db.runSync("INSERT INTO sessions(id,start_time,status) VALUES ('unowned',?,'active')", [start]);
    f.account.removeLocalAccountData('alice');
    assert.deepEqual(f.db.getAllSync('SELECT id FROM sessions ORDER BY id').map(row => row.id), ['ride-bob', 'unowned']);
    assert.equal(f.db.getFirstSync('SELECT count(*) AS n FROM session_samples').n, 1);
    assert.equal(f.queue.localRidePackets('ride-bob').length, 1);
    assert.equal(f.queue.localRidePackets('ride-alice').length, 0);
  } finally { f.sqlite.close(); }
});

test('MCU SOC percent and validity metadata survive local ride storage without conversion', () => {
  const f = fixture();
  try {
    f.queue.queueRide({ id: 'soc-ride', user_id: 'alice', started_at: start });
    const packet = { ts_ms: 1000, wheel_speed_mph: 0, motor_vm_v: 36, battery_percent: 73.25, battery_estimate_demo: false, motor_link_ok: true, motor_rx_age_ms: 0 };
    f.queue.queuePacket('soc-ride', 0, packet, start);
    f.queue.queuePacket('soc-ride', 1, { ...packet, ts_ms: 2000, battery_percent: null }, end);
    assert.deepEqual(f.queue.localRidePackets('soc-ride'), [packet, { ...packet, ts_ms: 2000, battery_percent: null }]);
  } finally { f.sqlite.close(); }
});

test('fault history retains original receipt timestamps and is scoped to the ride owner', () => {
  const f = fixture();
  try {
    f.queue.queueRide({ id: 'fault-ride', user_id: 'alice', started_at: start });
    const packet = { ts_ms: 1000, wheel_speed_mph: 0, motor_vm_v: 36, battery_percent: 50,
      motor_fault_code: 14, throttle_fault_code: 2, motor_error_reason: 'Gate-driver configuration', motor_link_ok: true, motor_rx_age_ms: 0 };
    f.queue.queuePacket('fault-ride', 0, packet, start);
    f.queue.queuePacket('fault-ride', 1, { ...packet, ts_ms: 2000, motor_fault_code: 0, throttle_fault_code: 0 }, end);
    const saved = f.queue.localRecordedRidePackets('fault-ride', 'alice');
    assert.equal(saved.length, 2);
    assert.equal(saved[0].received_at, start);
    assert.equal(saved[1].received_at, end);
    assert.equal(saved[0].payload.motor_fault_code, 14);
    assert.deepEqual(f.queue.localRecordedRidePackets('fault-ride', 'bob'), []);
  } finally { f.sqlite.close(); }
});
