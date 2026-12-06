-- v4.2 unavailable sensor values are JSON null, not zero. Keep raw packets.
do $$
declare item record;
begin
  for item in select conname from pg_constraint
    where conrelid = 'public.telemetry_packets'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%jsonb_typeof%'
      and (pg_get_constraintdef(oid) like '%wheel_speed_mph%'
        or pg_get_constraintdef(oid) like '%battery_percent%'
        or pg_get_constraintdef(oid) like '%motor_vm_v%')
  loop
    execute format('alter table public.telemetry_packets drop constraint %I', item.conname);
  end loop;
end $$;

alter table public.telemetry_packets
  add constraint telemetry_speed_nullable check (jsonb_typeof(payload->'wheel_speed_mph') = 'null' or
    (jsonb_typeof(payload->'wheel_speed_mph') = 'number' and (payload->>'wheel_speed_mph')::numeric >= 0)),
  add constraint telemetry_voltage_nullable check (jsonb_typeof(payload->'motor_vm_v') = 'null' or
    (jsonb_typeof(payload->'motor_vm_v') = 'number' and (payload->>'motor_vm_v')::numeric >= 0)),
  add constraint telemetry_battery_nullable check (jsonb_typeof(payload->'battery_percent') = 'null' or
    (jsonb_typeof(payload->'battery_percent') = 'number' and (payload->>'battery_percent')::numeric between 0 and 100));

create or replace view public.telemetry_ride_summaries with (security_invoker = true) as
select r.id, r.user_id, r.started_at, r.ended_at,
  count(p.sequence)::integer as packet_count,
  avg((case when (p.payload->>'motor_link_ok' is distinct from 'false' and coalesce((p.payload->>'motor_rx_age_ms')::numeric, 0) <= 1000 and (p.payload->>'esp_revision' is distinct from '4.2' or (p.payload->>'motor_link_ok' = 'true' and p.payload->>'motor_rx_age_ms' is not null))) then (p.payload->>'wheel_speed_mph')::numeric else null end)) as avg_speed_mph,
  min((case when (p.payload->>'motor_link_ok' is distinct from 'false' and coalesce((p.payload->>'motor_rx_age_ms')::numeric, 0) <= 1000 and (p.payload->>'esp_revision' is distinct from '4.2' or (p.payload->>'motor_link_ok' = 'true' and p.payload->>'motor_rx_age_ms' is not null))) then (p.payload->>'wheel_speed_mph')::numeric else null end)) as min_speed_mph,
  max((case when (p.payload->>'motor_link_ok' is distinct from 'false' and coalesce((p.payload->>'motor_rx_age_ms')::numeric, 0) <= 1000 and (p.payload->>'esp_revision' is distinct from '4.2' or (p.payload->>'motor_link_ok' = 'true' and p.payload->>'motor_rx_age_ms' is not null))) then (p.payload->>'wheel_speed_mph')::numeric else null end)) as max_speed_mph,
  avg((case when (p.payload->>'motor_link_ok' is distinct from 'false' and coalesce((p.payload->>'motor_rx_age_ms')::numeric, 0) <= 1000 and (p.payload->>'esp_revision' is distinct from '4.2' or (p.payload->>'motor_link_ok' = 'true' and p.payload->>'motor_rx_age_ms' is not null))) then (p.payload->>'battery_percent')::numeric else null end)) as avg_battery_percent,
  min((case when (p.payload->>'motor_link_ok' is distinct from 'false' and coalesce((p.payload->>'motor_rx_age_ms')::numeric, 0) <= 1000 and (p.payload->>'esp_revision' is distinct from '4.2' or (p.payload->>'motor_link_ok' = 'true' and p.payload->>'motor_rx_age_ms' is not null))) then (p.payload->>'battery_percent')::numeric else null end)) as min_battery_percent,
  max((case when (p.payload->>'motor_link_ok' is distinct from 'false' and coalesce((p.payload->>'motor_rx_age_ms')::numeric, 0) <= 1000 and (p.payload->>'esp_revision' is distinct from '4.2' or (p.payload->>'motor_link_ok' = 'true' and p.payload->>'motor_rx_age_ms' is not null))) then (p.payload->>'battery_percent')::numeric else null end)) as max_battery_percent,
  (array_agg((case when (p.payload->>'motor_link_ok' is distinct from 'false' and coalesce((p.payload->>'motor_rx_age_ms')::numeric, 0) <= 1000 and (p.payload->>'esp_revision' is distinct from '4.2' or (p.payload->>'motor_link_ok' = 'true' and p.payload->>'motor_rx_age_ms' is not null))) then (p.payload->>'battery_percent')::numeric else null end) order by p.sequence) filter (where p.sequence is not null))[1] as start_battery_percent,
  (array_agg((case when (p.payload->>'motor_link_ok' is distinct from 'false' and coalesce((p.payload->>'motor_rx_age_ms')::numeric, 0) <= 1000 and (p.payload->>'esp_revision' is distinct from '4.2' or (p.payload->>'motor_link_ok' = 'true' and p.payload->>'motor_rx_age_ms' is not null))) then (p.payload->>'battery_percent')::numeric else null end) order by p.sequence desc) filter (where p.sequence is not null))[1] as end_battery_percent,
  coalesce(bool_or(p.payload->>'battery_estimate_demo' = 'true'), false) as battery_is_estimated,
  (array_agg(jsonb_build_object('lat', (p.payload->>'lat')::numeric, 'lng', (p.payload->>'lng')::numeric) order by p.sequence)
    filter (where p.payload->>'gnss_fix' = 'true' and jsonb_typeof(p.payload->'lat') = 'number' and jsonb_typeof(p.payload->'lng') = 'number'))[1] as start_location,
  (array_agg(jsonb_build_object('lat', (p.payload->>'lat')::numeric, 'lng', (p.payload->>'lng')::numeric) order by p.sequence desc)
    filter (where p.payload->>'gnss_fix' = 'true' and jsonb_typeof(p.payload->'lat') = 'number' and jsonb_typeof(p.payload->'lng') = 'number'))[1] as end_location
from public.telemetry_rides r
left join public.telemetry_packets p on p.ride_id = r.id and p.user_id = r.user_id
where r.upload_complete and r.ended_at is not null
group by r.id;

