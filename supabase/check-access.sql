-- Read-only administrator check. Does not change records, policies or launch status.
select c.relname as table_name, c.relrowsecurity as rls_enabled,
       exists(select 1 from pg_policies p where p.schemaname='public'
              and p.tablename=c.relname and p.policyname='owner_read') as owner_read_policy
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r' and c.relname in
('owner_config','events','handsets','obligations','movements','journal','tac_cache',
 'daily_closings','backup_runs','closing_audit','lookup_requests','launch_control',
 'launch_checks','launch_audit','opening_runs','integration_status','resale_items')
order by c.relname;

select email, owner_id is not null as owner_uuid_pinned from public.owner_config;

select environment,trading_enabled,opening_complete from public.launch_control;
