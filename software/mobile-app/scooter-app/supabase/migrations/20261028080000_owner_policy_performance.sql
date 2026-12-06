-- Evaluate the current account once per query, and expose owner data only to
-- authenticated callers. No records are removed or reassigned.
alter policy "Users can view own profile" on public.profiles
  to authenticated using ((select auth.uid()) = id);
alter policy "Users can update own profile" on public.profiles
  to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
alter policy "Users can insert own profile" on public.profiles
  to authenticated with check ((select auth.uid()) = id);
alter policy "Users can view own ride sessions" on public.ride_sessions
  to authenticated using ((select auth.uid()) = user_id);
alter policy "Users can insert own ride sessions" on public.ride_sessions
  to authenticated with check ((select auth.uid()) = user_id);

revoke all on public.profiles, public.ride_sessions from anon;
grant select, insert, update on public.profiles to authenticated;
grant select, insert on public.ride_sessions to authenticated;
create index if not exists ride_sessions_owner_started on public.ride_sessions(user_id, started_at desc);
create index if not exists telemetry_packets_owner_ride on public.telemetry_packets(user_id, ride_id, sequence);
