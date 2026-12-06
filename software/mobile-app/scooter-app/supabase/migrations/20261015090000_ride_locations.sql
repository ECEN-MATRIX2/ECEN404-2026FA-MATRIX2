-- Locations are derived from stored packets; duration uses ride timestamps.
create or replace view public.telemetry_ride_summaries with (security_invoker = true) as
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
  coalesce(bool_or(p.payload->>'battery_estimate_demo' = 'true'), false) as battery_is_estimated,
  (array_agg(jsonb_build_object('lat', (p.payload->>'lat')::numeric, 'lng', (p.payload->>'lng')::numeric) order by p.sequence)
    filter (where p.payload->>'gnss_fix' = 'true' and jsonb_typeof(p.payload->'lat') = 'number' and jsonb_typeof(p.payload->'lng') = 'number'))[1] as start_location,
  (array_agg(jsonb_build_object('lat', (p.payload->>'lat')::numeric, 'lng', (p.payload->>'lng')::numeric) order by p.sequence desc)
    filter (where p.payload->>'gnss_fix' = 'true' and jsonb_typeof(p.payload->'lat') = 'number' and jsonb_typeof(p.payload->'lng') = 'number'))[1] as end_location
from public.telemetry_rides r
left join public.telemetry_packets p on p.ride_id = r.id and p.user_id = r.user_id
where r.upload_complete and r.ended_at is not null
group by r.id;

-- Reserved for future confirmed major fault events.
alter table public.telemetry_rides add column if not exists major_faults jsonb not null default '[]'::jsonb;
