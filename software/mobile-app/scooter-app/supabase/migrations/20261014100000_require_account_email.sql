-- Enforce email presence even when a client bypasses the signup form.
-- Existing accounts are untouched; test accounts must migrate to a real email.
create or replace function public.require_account_email()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.email is null
     or new.email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     or lower(new.email) like '%@test.local' then
    raise exception 'A valid account email is required';
  end if;
  return new;
end;
$$;

create trigger require_account_email
before insert or update of email on auth.users
for each row execute function public.require_account_email();
