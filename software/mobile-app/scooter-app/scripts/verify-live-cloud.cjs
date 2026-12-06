// Opt-in integration check: creates two disposable QA accounts and synthetic
// rides in the configured live project, then removes ONLY those new accounts.
// Existing administrative keys are retrieved into memory through the signed-in
// Supabase CLI. They are never written to .env, logs, or build artifacts.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');
const { createClient } = require('@supabase/supabase-js');
const { fixture } = require('./sqlite-fixture.cjs');
const root = path.resolve(__dirname, '..');
const ref = 'lbnnepurdgjhkozjjpzr';
if (!process.argv.includes('--create-disposable-accounts')) throw new Error('Explicit --create-disposable-accounts flag required.');
const cli = path.join(root, 'node_modules/@supabase/cli-windows-x64/bin/supabase.exe');
const keyResult = spawnSync(cli, ['projects', 'api-keys', '--project-ref', ref, '--reveal', '--output', 'json', '--output-format', 'json'], { cwd: root, encoding: 'utf8', windowsHide: true });
if (keyResult.status !== 0) throw new Error('Cannot retrieve Supabase keys. No accounts created.');
const keys = JSON.parse(keyResult.stdout);
const adminKey = keys.find(key => key.name === 'service_role')?.api_key;
const anonKey = keys.find(key => key.name === 'anon')?.api_key;
if (!adminKey || !anonKey) throw new Error('Required project keys unavailable. No accounts created.');
const url = `https://${ref}.supabase.co`;
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(url, adminKey, options);
const created = [];
const clients = [];
const run = new Date().toISOString().replace(/[^0-9]/g, '');
const report = { project: ref, started_at: new Date().toISOString(), checks: [], temporary_accounts_created: 0, temporary_accounts_removed: 0 };
function passed(name) { report.checks.push({ name, passed: true }); console.log('PASS ' + name); }
async function ok(request) { const result = await request; if (result.error) throw new Error(result.error.message); return result.data; }
async function main() {
  const before = await ok(admin.auth.admin.listUsers({ page: 1, perPage: 1000 }));
  report.accounts_before = before.users.length;
  let f;
  try {
    for (const letter of ['a', 'b']) {
      const email = `matrix2-qa-${run}-${letter}@example.com`;
      const password = crypto.randomBytes(32).toString('base64url');
      const data = await ok(admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { matrix2_launch_test: run } }));
      assert.ok(data.user?.id);
      created.push(data.user.id); report.temporary_accounts_created++;
      const client = createClient(url, anonKey, options);
      await ok(client.auth.signInWithPassword({ email, password }));
      clients.push(client);
    }
    passed('two temporary accounts sign in through the public auth API');
    const [a, b] = clients;
    const [alice, bob] = created;
    const rideId = `launch-qa-${run}`;
    const start = new Date(Date.now() - 500000).toISOString();
    const end = new Date().toISOString();
    await ok(a.from('profiles').upsert({ id: alice, email: `matrix2-qa-${run}-a@example.com` }));
    passed('authenticated profile upsert succeeds');
    let interrupt = true;
    let batchRequests = 0;
    const uploadClient = { from(table) {
      if (table === 'telemetry_packets') {
        batchRequests++;
        if (interrupt) return { upsert: async () => ({ error: new Error('Simulated network interruption') }) };
      }
      return a.from(table);
    } };
    f = fixture({ './supabase': { supabase: uploadClient } });
    const { syncCloudRides } = f.load('src/lib/cloudRides.ts');
    f.sessions.createSession(rideId, start, alice);
    f.queue.queueRide({ id: rideId, user_id: alice, started_at: start });
    f.queue.endQueuedRide(rideId, end);
    for (let i = 0; i < 450; i++) {
      const available = i % 3 !== 0;
      f.queue.queuePacket(rideId, i, {
        ts_ms: i * 1000, wheel_speed_mph: available ? 10 : null,
        battery_percent: available ? 80 : null, motor_vm_v: available ? 36 : null,
        motor_link_ok: available, motor_rx_age_ms: 0, esp_revision: '4.3',
        gnss_fix: true, lat: 0, lng: 0,
      }, new Date(Date.parse(start) + i * 1000).toISOString());
    }
    await assert.rejects(syncCloudRides(alice), /Simulated network interruption/);
    assert.equal(f.queue.pendingRides(alice).length, 1);
    assert.equal((await ok(a.from('telemetry_ride_summaries').select('*').eq('id', rideId))).length, 0);
    passed('interrupted upload stays in SQLite and is hidden from cloud history');
    interrupt = false; batchRequests = 0;
    await syncCloudRides(alice);
    assert.equal(batchRequests, 3);
    assert.equal(f.queue.pendingRides(alice).length, 0);
    let summary = (await ok(a.from('telemetry_ride_summaries').select('*').eq('id', rideId).single()));
    assert.equal(summary.packet_count, 450);
    assert.equal(Number(summary.avg_speed_mph), 10);
    assert.deepEqual(summary.start_location, { lat: 0, lng: 0 });
    passed('actual app sync uploads 450 packets in three batches and reads the summary');
    f.db.runSync('UPDATE cloud_ride_queue SET synced = 0 WHERE id = ?', [rideId]);
    await syncCloudRides(alice);
    summary = await ok(a.from('telemetry_ride_summaries').select('*').eq('id', rideId).single());
    assert.equal(summary.packet_count, 450);
    passed('repeated upload is idempotent with no duplicate packets');
    for (const table of ['profiles', 'telemetry_rides', 'telemetry_packets', 'telemetry_ride_summaries']) {
      const rows = await ok(b.from(table).select('*'));
      assert.equal(rows.length, 0, table + ' leaked another user');
    }
    assert.ok((await b.from('telemetry_rides').insert({ id: 'forged-' + run, user_id: alice, started_at: start })).error);
    assert.equal((await ok(b.from('telemetry_rides').update({ upload_complete: false }).eq('id', rideId).select('id'))).length, 0);
    passed('second account cannot read, create as, or update the first account');
    const anonymous = createClient(url, anonKey, options);
    assert.ok((await anonymous.from('telemetry_rides').select('*')).error);
    assert.ok((await anonymous.rpc('delete_own_account')).error);
    passed('anonymous callers cannot access rides or delete accounts');
    await ok(a.rpc('delete_own_account'));
    f.account.removeLocalAccountData(alice);
    assert.equal(f.queue.localCompletedRides(alice).length, 0);
    assert.ok((await admin.auth.admin.getUserById(alice)).error);
    assert.equal((await ok(admin.from('telemetry_rides').select('id').eq('id', rideId))).length, 0);
    assert.ok((await a.from('profiles').upsert({ id: alice, email: 'deleted@example.com' })).error);
    passed('self-deletion cascades cloud data and an old JWT cannot recreate it');
    await ok(b.rpc('delete_own_account'));
    passed('second disposable account can delete only itself');
  } finally {
    for (const id of created) {
      const result = await admin.auth.admin.getUserById(id);
      if (result.data?.user) {
        if (result.data.user.user_metadata?.matrix2_launch_test !== run) throw new Error('Refusing to clean up an account not owned by this QA run.');
        await ok(admin.auth.admin.deleteUser(id));
      }
      if ((await admin.auth.admin.getUserById(id)).error) report.temporary_accounts_removed++;
    }
    f?.sqlite.close();
    const after = await ok(admin.auth.admin.listUsers({ page: 1, perPage: 1000 }));
    report.accounts_after = after.users.length;
    report.existing_accounts_preserved = before.users.every(user => after.users.some(remaining => remaining.id === user.id));
    report.finished_at = new Date().toISOString();
    fs.mkdirSync(path.join(root, 'artifacts'), { recursive: true });
    fs.writeFileSync(path.join(root, 'artifacts/live-cloud-verification.json'), JSON.stringify(report, null, 2));
  }
  assert.equal(report.existing_accounts_preserved, true);
  assert.equal(report.accounts_before, report.accounts_after);
  passed('both original accounts preserved; all temporary accounts removed');
  fs.writeFileSync(path.join(root, 'artifacts/live-cloud-verification.json'), JSON.stringify(report, null, 2));
}
main().catch(error => { console.error('Live verification failed: ' + error.message); process.exitCode = 1; });
