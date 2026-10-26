-- READ ONLY: run in the EXISTING Supabase project's SQL Editor.
-- No stock/customer/payment values, credentials or owner-email values are returned.
begin read only;
select current_database() as database_name,version() as database_version;
select table_name,column_name,data_type from information_schema.columns
 where table_schema='public' order by table_name,ordinal_position;
select c.relname as table_name,c.relrowsecurity as rls_enabled,
 ((xpath('/table/row/n/text()',query_to_xml(format('select count(*) as n from public.%I',c.relname),false,true,'')))[1]::text)::bigint as row_count
 from pg_class c join pg_namespace ns on ns.oid=c.relnamespace
 where ns.nspname='public' and c.relkind='r' order by c.relname;
select conrelid::regclass::text as source_table,confrelid::regclass::text as target_table,
 conname,pg_get_constraintdef(oid) as definition from pg_constraint
 where contype='f' and (connamespace='public'::regnamespace or confrelid in(select oid from pg_class where relnamespace='public'::regnamespace)) order by 1,3;
select tablename,policyname,roles,cmd,qual,with_check from pg_policies where schemaname='public' order by tablename,policyname;
select event_object_schema,event_object_table,trigger_name,action_timing,event_manipulation from information_schema.triggers where event_object_schema='public' order by 1,2,3;
select proname,pg_get_function_identity_arguments(p.oid) as arguments,
 md5(pg_get_functiondef(p.oid)) as definition_fingerprint,
 has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute
 from pg_proc p join pg_namespace ns on ns.oid=p.pronamespace
 where ns.nspname='public' and (proname like '\_post%' escape '\' or proname in ('post_event','snapshot','restore_backup','service_backup','is_owner')) order by proname;
select to_jsonb(c)-'ledger_epoch' as readiness_flags from public.launch_control c;
select status,created_at,checksum is not null as has_checksum,drive_file_id is not null as has_offsite_reference
 from public.backup_runs order by id desc limit 5;
-- A SUCCESS log is evidence of a recorded job only, not proof its file can be restored.
commit;
