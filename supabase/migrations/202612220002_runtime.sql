-- Apply after the schema migration. Set the login password separately.
begin;
do $$
begin
  if not exists (select from pg_roles where rolname = 'verity_runtime') then
    create role verity_runtime login;
  end if;
end
$$;

grant usage on schema verity to verity_runtime;
grant select, insert, update on verity.cards to verity_runtime;
grant select, insert on verity.events to verity_runtime;
grant select, insert, update, delete on verity.pending to verity_runtime;

-- Only the backend connects as this role. It enforces wallet ownership.
do $$
declare
  t text;
begin
  foreach t in array array['cards','events','pending'] loop
    if not exists (
      select from pg_policies where schemaname='verity'
        and tablename=t and policyname='app_' || t
    ) then
      execute format('create policy %I on verity.%I to verity_runtime using (true) with check (true)', 'app_' || t, t);
    end if;
  end loop;
end
$$;
commit;
