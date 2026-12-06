const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

test('all cloud migrations apply; RLS, nullable telemetry, summaries, and self-deletion work in PostgreSQL', async () => {
  const pg = new PGlite();
  const alice = '11111111-1111-4111-8111-111111111111';
  const bob = '22222222-2222-4222-8222-222222222222';
  try {
    await pg.exec(`
      CREATE ROLE anon NOLOGIN;
      CREATE ROLE authenticated NOLOGIN;
      CREATE SCHEMA auth;
      CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
        SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      GRANT USAGE ON SCHEMA auth, public TO anon, authenticated;
      GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT,INSERT,UPDATE,DELETE ON TABLES TO authenticated;
    `);
    const dir = path.resolve(__dirname, '../supabase/migrations');
    const migrations = fs.readdirSync(dir).filter(name => name.endsWith('.sql')).sort();
    assert.equal(new Set(migrations.map(name => name.split('_')[0])).size, migrations.length, 'migration versions must be unique');
    for (const file of migrations) await pg.exec(fs.readFileSync(path.join(dir, file), 'utf8'));
    await pg.query('INSERT INTO auth.users(id,email) VALUES ($1,$2),($3,$4)', [alice, 'alice@example.com', bob, 'bob@example.com']);
    await assert.rejects(pg.query('INSERT INTO auth.users(id,email) VALUES (gen_random_uuid(),$1)', ['bad@test.local']));
    await pg.exec(`SET ROLE authenticated; SET request.jwt.claim.sub = '${alice}';`);
    await pg.query('INSERT INTO public.profiles(id,email) VALUES ($1,$2)', [alice, 'alice@example.com']);
    await pg.query(`INSERT INTO public.telemetry_rides(id,user_id,started_at,ended_at) VALUES ('ride-a',$1,'2026-10-28T05:00:00Z','2026-10-28T05:01:00Z')`, [alice]);
    await assert.rejects(pg.query(`INSERT INTO public.telemetry_rides(id,user_id,started_at) VALUES ('forged',$1,now())`, [bob]));
    const packet = { ts_ms: 1000, wheel_speed_mph: null, battery_percent: null, motor_vm_v: null, motor_link_ok: false, esp_revision: '4.3' };
    await pg.query(`INSERT INTO public.telemetry_packets(ride_id,user_id,sequence,received_at,payload) VALUES ('ride-a',$1,0,now(),$2)`, [alice, JSON.stringify(packet)]);
    const good = { ...packet, wheel_speed_mph: 10, battery_percent: 73.25, battery_estimate_demo: false, motor_simulated: false, motor_vm_v: 36, motor_link_ok: true, motor_rx_age_ms: 0, gnss_fix: true, lat: 0, lng: 0 };
    await pg.query(`INSERT INTO public.telemetry_packets(ride_id,user_id,sequence,received_at,payload) VALUES ('ride-a',$1,1,now(),$2)`, [alice, JSON.stringify(good)]);
    const stale = { ...good, motor_rx_age_ms: 5000, wheel_speed_mph: 999 };
    await pg.query(`INSERT INTO public.telemetry_packets(ride_id,user_id,sequence,received_at,payload) VALUES ('ride-a',$1,2,now(),$2)`, [alice, JSON.stringify(stale)]);
    const missingAge = { ...good, wheel_speed_mph: 777, lat: 999, lng: 'invalid' };
    delete missingAge.motor_rx_age_ms;
    await pg.query(`INSERT INTO public.telemetry_packets(ride_id,user_id,sequence,received_at,payload) VALUES ('ride-a',$1,3,now(),$2)`, [alice, JSON.stringify(missingAge)]);
    assert.equal((await pg.query('SELECT * FROM public.telemetry_ride_summaries')).rows.length, 0, 'partial uploads must not appear in history');
    await pg.exec("UPDATE public.telemetry_rides SET upload_complete = true WHERE id = 'ride-a';");
    const summary = (await pg.query('SELECT * FROM public.telemetry_ride_summaries')).rows[0];
    assert.equal(Number(summary.avg_speed_mph), 10);
    assert.equal(Number(summary.avg_battery_percent), 73.25, 'MCU SOC retains percent units in cloud aggregates');
    assert.equal(summary.battery_is_estimated, false);
    const storedSoc = (await pg.query("SELECT payload FROM public.telemetry_packets WHERE ride_id = 'ride-a' AND sequence = 1")).rows[0].payload;
    assert.equal(storedSoc.battery_percent, 73.25);
    assert.equal(storedSoc.battery_estimate_demo, false);
    assert.equal(summary.packet_count, 4);
    assert.deepEqual(summary.start_location, { lat: 0, lng: 0 });
    await pg.exec(`SET request.jwt.claim.sub = '${bob}';`);
    for (const table of ['profiles', 'telemetry_rides', 'telemetry_packets', 'telemetry_ride_summaries']) {
      assert.equal((await pg.query('SELECT * FROM public.' + table)).rows.length, 0, `${table} must hide other accounts`);
    }
    await assert.rejects(pg.query(`INSERT INTO public.telemetry_packets(ride_id,user_id,sequence,received_at,payload) VALUES ('ride-a',$1,4,now(),$2)`, [bob, JSON.stringify(good)]));
    await pg.exec('RESET ROLE; SET ROLE anon; RESET request.jwt.claim.sub;');
    await assert.rejects(pg.query('SELECT public.delete_own_account()'));
    await assert.rejects(pg.query('SELECT * FROM public.telemetry_rides'));
    await pg.exec(`RESET ROLE; SET ROLE authenticated; SET request.jwt.claim.sub = '${alice}';`);
    await pg.query('SELECT public.delete_own_account()');
    await assert.rejects(pg.query('INSERT INTO public.profiles(id,email) VALUES ($1,$2)', [alice, 'alice@example.com']), 'an old JWT cannot recreate deleted user data');
    await pg.exec('RESET ROLE;');
    assert.deepEqual((await pg.query('SELECT id FROM auth.users')).rows.map(row => row.id), [bob]);
    for (const table of ['profiles', 'telemetry_rides', 'telemetry_packets']) assert.equal((await pg.query('SELECT * FROM public.' + table)).rows.length, 0);
  } finally { await pg.close(); }
});
