-- Keep cloud summaries consistent with motorLinkFresh() in the app, including
-- firmware 4.3's required link status/age, and ignore invalid location ranges.
create or replace view public.telemetry_ride_summaries with (security_invoker = true) as
with packets as (
  select p.*,
    case
      when payload->>'motor_link_ok' = 'false' then false
      when payload->>'esp_revision' in ('4.2', '4.3')
        and (payload->>'motor_link_ok' is distinct from 'true'
          or jsonb_typeof(payload->'motor_rx_age_ms') is distinct from 'number') then false
      when jsonb_typeof(payload->'motor_rx_age_ms') = 'number'
        then (payload->>'motor_rx_age_ms')::numeric between 0 and 1000
      else true
    end as motor_fresh,
    case when jsonb_typeof(payload->'lat') = 'number' then (payload->>'lat')::numeric end as latitude,
    case when jsonb_typeof(payload->'lng') = 'number' then (payload->>'lng')::numeric end as longitude
  from public.telemetry_packets p
)
select r.id, r.user_id, r.started_at, r.ended_at,
  count(p.sequence)::integer as packet_count,
  avg((p.payload->>'wheel_speed_mph')::numeric) filter (where p.motor_fresh) as avg_speed_mph,
  min((p.payload->>'wheel_speed_mph')::numeric) filter (where p.motor_fresh) as min_speed_mph,
  max((p.payload->>'wheel_speed_mph')::numeric) filter (where p.motor_fresh) as max_speed_mph,
  avg((p.payload->>'battery_percent')::numeric) filter (where p.motor_fresh) as avg_battery_percent,
  min((p.payload->>'battery_percent')::numeric) filter (where p.motor_fresh) as min_battery_percent,
  max((p.payload->>'battery_percent')::numeric) filter (where p.motor_fresh) as max_battery_percent,
  (array_agg(case when p.motor_fresh then (p.payload->>'battery_percent')::numeric end order by p.sequence)
    filter (where p.sequence is not null))[1] as start_battery_percent,
  (array_agg(case when p.motor_fresh then (p.payload->>'battery_percent')::numeric end order by p.sequence desc)
    filter (where p.sequence is not null))[1] as end_battery_percent,
  coalesce(bool_or(p.payload->>'battery_estimate_demo' = 'true'), false) as battery_is_estimated,
  (array_agg(jsonb_build_object('lat', p.latitude, 'lng', p.longitude) order by p.sequence)
    filter (where p.payload->>'gnss_fix' = 'true' and p.latitude between -90 and 90 and p.longitude between -180 and 180))[1] as start_location,
  (array_agg(jsonb_build_object('lat', p.latitude, 'lng', p.longitude) order by p.sequence desc)
    filter (where p.payload->>'gnss_fix' = 'true' and p.latitude between -90 and 90 and p.longitude between -180 and 180))[1] as end_location
from public.telemetry_rides r
left join packets p on p.ride_id = r.id and p.user_id = r.user_id
where r.upload_complete and r.ended_at is not null
group by r.id;
