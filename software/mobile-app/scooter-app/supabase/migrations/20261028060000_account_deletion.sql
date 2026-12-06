-- The caller can remove only their own account. There is no service key in the app.
-- Deploying this function does not delete or change any existing account.
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'Sign in before deleting an account' using errcode = '42501';
  end if;
  delete from auth.users where id = caller;
end;
$$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;

-- Existing foreign keys cascade profiles, rides, and telemetry. A client holding
-- a previously issued JWT cannot recreate rows for the removed auth user.
