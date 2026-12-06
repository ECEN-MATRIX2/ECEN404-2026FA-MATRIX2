create table public.telemetry_rides (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz,
  upload_complete boolean not null default false,
  unique (id, user_id),
  check (ended_at is null or ended_at >= started_at)
);

create table public.telemetry_packets (
  ride_id text not null,
  user_id uuid not null,
  sequence integer not null check (sequence >= 0),
  received_at timestamptz not null,
  payload jsonb not null,
  primary key (ride_id, sequence),
  foreign key (ride_id, user_id) references public.telemetry_rides(id, user_id) on delete cascade,
  check (jsonb_typeof(payload) = 'object'),
  check (payload ?& array['ts_ms', 'wheel_speed_mph', 'battery_percent', 'motor_vm_v']),
  check (jsonb_typeof(payload->'ts_ms') = 'number' and (payload->>'ts_ms')::numeric >= 0),
  check (jsonb_typeof(payload->'wheel_speed_mph') = 'number' and (payload->>'wheel_speed_mph')::numeric >= 0),
  check (jsonb_typeof(payload->'battery_percent') = 'number' and (payload->>'battery_percent')::numeric between 0 and 100),
  check (jsonb_typeof(payload->'motor_vm_v') = 'number' and (payload->>'motor_vm_v')::numeric >= 0)
);
create index telemetry_rides_owner_started on public.telemetry_rides(user_id, started_at desc);

alter table public.telemetry_rides enable row level security;
alter table public.telemetry_packets enable row level security;
create policy "Read own telemetry rides" on public.telemetry_rides for select to authenticated using ((select auth.uid()) = user_id);
create policy "Insert own telemetry rides" on public.telemetry_rides for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Update own telemetry rides" on public.telemetry_rides for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Read own packets" on public.telemetry_packets for select to authenticated using ((select auth.uid()) = user_id);
create policy "Insert own packets" on public.telemetry_packets for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Update own packets" on public.telemetry_packets for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Invoker permissions preserve row-level security in the aggregate view.
-- Only fully uploaded rides are shown, so partial batches cannot skew results.
create view public.telemetry_ride_summaries with (security_invoker = true) as
select r.id, r.user_id, r.started_at, r.ended_at,
  count(p.sequence)::integer as packet_count,
  avg((p.payload->>'wheel_speed_mph')::numeric) as avg_speed_mph,
  min((p.payload->>'wheel_speed_mph')::numeric) as min_speed_mph,
  max((p.payload->>'wheel_speed_mph')::numeric) as max_speed_mph,
  avg((p.payload->>'battery_percent')::numeric) as avg_battery_percent,
  min((p.payload->>'battery_percent')::numeric) as min_battery_percent,
  max((p.payload->>'battery_percent')::numeric) as max_battery_percent,
  (array_agg((p.payload->>'battery_percent')::numeric order by p.sequence) filter (where p.sequence is not null))[1] as start_battery_percent,
  (array_agg((p.payload->>'battery_percent')::numeric order by p.sequence desc) filter (where p.sequence is not null))[1] as end_battery_percent,
  coalesce(bool_or(p.payload->>'battery_estimate_demo' = 'true'), false) as battery_is_estimated
from public.telemetry_rides r
left join public.telemetry_packets p on p.ride_id = r.id and p.user_id = r.user_id
where r.upload_complete and r.ended_at is not null
group by r.id;

revoke all on public.telemetry_rides, public.telemetry_packets, public.telemetry_ride_summaries from anon;
grant select, insert, update on public.telemetry_rides, public.telemetry_packets to authenticated;
grant select on public.telemetry_ride_summaries to authenticated;
