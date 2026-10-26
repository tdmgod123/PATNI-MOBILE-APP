-- READ-ONLY verification. Run in the existing project's Supabase SQL Editor.
-- Does not migrate, reset, edit or delete business records.
select
 to_regprocedure('public.post_event(jsonb,uuid)') is not null as posting_rpc_exists,
 to_regprocedure('public._post_v10(jsonb,uuid,timestamp with time zone,boolean)') is not null as migration_011_wrapper_exists,
 exists(select 1 from information_schema.columns where table_schema='public' and table_name='launch_control' and column_name='money_entry_available') as money_entry_flag_exists;
select
 position('_post_v11' in coalesce(pg_get_functiondef(to_regprocedure('public._post(jsonb,uuid,timestamp with time zone,boolean)')),''))>0 as migration_012_is_active;
select c.relname as table_name,c.relrowsecurity as rls_enabled
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname in ('events','handsets','obligations','movements','journal','stock_edit_audit','launch_control')
order by c.relname;
select p.proname,has_function_privilege('anon',p.oid,'EXECUTE') as anonymous_can_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') as signed_in_can_execute
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('_post','_post_v10','_post_v11','_active_balance','_imei_reference','_correction_root','post_event');
-- Expected: first four checks true, all seven RLS flags true,
-- internal _post/_post_v10 not callable by anon/authenticated,
-- post_event callable only by authenticated (it verifies owner identity itself).
-- This checks schema/permissions only; it cannot prove that a backup is available.
