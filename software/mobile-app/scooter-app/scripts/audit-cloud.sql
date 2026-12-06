select jsonb_build_object(
  'public_objects', (select coalesce(jsonb_agg(jsonb_build_object('name', c.relname, 'kind', c.relkind, 'rls', c.relrowsecurity)), '[]'::jsonb)
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r','v','p')),
  'existing_auth_accounts', (select count(*) from auth.users),
  'auth_triggers', (select coalesce(jsonb_agg(tgname), '[]'::jsonb) from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal),
  'migration_history', to_regclass('supabase_migrations.schema_migrations')
) as audit;
