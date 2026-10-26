-- INSTALL ONLY. No reset or restore runs when this file is installed.
-- Execute only as the existing project's administrator after schema review.
create schema if not exists patni_admin;
revoke all on schema patni_admin from public,anon,authenticated,service_role;
create table if not exists patni_admin.clean_start_backups(
 id uuid primary key,created_at timestamptz not null default now(),reason text not null,
 row_counts jsonb not null,backup jsonb not null,new_ledger_epoch uuid not null);
alter table patni_admin.clean_start_backups enable row level security;
revoke all on patni_admin.clean_start_backups from public,anon,authenticated,service_role;
alter table patni_admin.clean_start_backups add column if not exists status text not null default 'LEGACY';
alter table patni_admin.clean_start_backups add column if not exists archive_sha256 text;
alter table patni_admin.clean_start_backups add column if not exists business_signature text;
alter table patni_admin.clean_start_backups add column if not exists source_ledger_epoch uuid;
alter table patni_admin.clean_start_backups add column if not exists verified_at timestamptz;
alter table patni_admin.clean_start_backups add column if not exists verification_receipt jsonb;
alter table patni_admin.clean_start_backups add column if not exists completed_at timestamptz;
alter table patni_admin.clean_start_backups add column if not exists post_reset_signature text;
alter table patni_admin.clean_start_backups add column if not exists restored_at timestamptz;

create or replace function patni_admin.business_tables() returns text[] language sql immutable as $$
 select array['events','handsets','obligations','movements','journal','resale_items','stock_edit_audit','daily_closings','closing_audit','opening_runs','launch_audit']::text[]
$$;
create or replace function patni_admin.collect_rows(names text[]) returns jsonb language plpgsql set search_path=public,patni_admin set timezone='UTC' as $$
declare name text; rows jsonb; result jsonb:='{}';begin
 foreach name in array names loop
  if to_regclass('public.'||name) is null then raise exception 'Required table missing: %. Inspect migrations first',name;end if;
  execute format('select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),''[]''::jsonb) from public.%I t',name) into rows;
  result:=result||jsonb_build_object(name,rows);
 end loop;return result;
end$$;
-- Normalize numeric scale so JSON export/import preserves the checksum (10.00 = 10).
create or replace function patni_admin.canonical_json(v jsonb) returns jsonb language plpgsql immutable as $$
declare result jsonb; entry record;begin
 if jsonb_typeof(v)='number' then return to_jsonb(trim_scale((v#>>'{}')::numeric));
 elsif jsonb_typeof(v)='object' then
  result:='{}';for entry in select key,value from jsonb_each(v) loop result:=result||jsonb_build_object(entry.key,patni_admin.canonical_json(entry.value));end loop;return result;
 elsif jsonb_typeof(v)='array' then return coalesce((select jsonb_agg(patni_admin.canonical_json(x) order by ord) from jsonb_array_elements(v) with ordinality a(x,ord)),'[]');
 else return v;end if;
end$$;
create or replace function patni_admin.digest(v jsonb) returns text language sql immutable as $$
 select encode(sha256(convert_to(patni_admin.canonical_json(v)::text,'UTF8')),'hex')
$$;
create or replace function patni_admin.business_signature() returns text language sql stable set search_path=public,patni_admin as $$
 select patni_admin.digest(patni_admin.collect_rows(patni_admin.business_tables()))
$$;
create or replace function patni_admin.require_known_schema() returns void language plpgsql set search_path=public,patni_admin as $$
declare extra text;begin
 select string_agg(tablename,', ' order by tablename) into extra from pg_tables where schemaname='public' and tablename<>all(patni_admin.business_tables()||array['owner_config','launch_control','launch_checks','integration_status','tac_cache','lookup_requests','backup_runs']);
 if extra is not null then raise exception 'Unreviewed public tables: %. Inspect supplier/customer/other relationships before reset',extra;end if;
 select string_agg(conrelid::regclass::text||'.'||conname,', ') into extra from pg_constraint
 where contype='f' and confrelid in(select to_regclass('public.'||name) from unnest(patni_admin.business_tables()) name)
 and conrelid not in(select to_regclass('public.'||name) from unnest(patni_admin.business_tables()) name);
 if extra is not null then raise exception 'Unreviewed incoming foreign keys: %. Cascade/other dependent data must be reviewed before reset',extra;end if;
 select string_agg(tgrelid::regclass::text||'.'||tgname,', ') into extra from pg_trigger where not tgisinternal and tgrelid in(select to_regclass('public.'||name) from unnest(patni_admin.business_tables()) name);
 if extra is not null then raise exception 'Unreviewed business triggers: %. Review side effects before reset',extra;end if;

 if to_regprocedure('public._post_v11(jsonb,uuid,timestamp with time zone,boolean)') is null or not exists(select 1 from launch_control where id=true and outstanding_management_available) then raise exception 'Verify compatible migrations through 012 before preparing Fresh Start';end if;
end$$;
create or replace function patni_admin.prepare_fresh_start(request_id uuid,reason text)
returns jsonb language plpgsql set search_path=public,patni_admin as $$
declare archive jsonb; tables jsonb; counts jsonb; signature text; saved patni_admin.clean_start_backups%rowtype; epoch uuid;begin
 if request_id is null or length(trim(coalesce(reason,'')))<10 then raise exception 'Provide a unique plan ID and a clear reason';end if;
 perform pg_advisory_xact_lock(739241);perform patni_admin.require_known_schema();
 select ledger_epoch into strict epoch from launch_control where id=true for update;
 signature:=patni_admin.business_signature();select * into saved from patni_admin.clean_start_backups where id=request_id;
 if found then
  if saved.status<>'PREPARED' or saved.business_signature<>signature or saved.source_ledger_epoch is distinct from epoch then raise exception 'This plan is completed or stale. Prepare a new plan and verify its backup again';end if;
  return jsonb_build_object('backup_id',request_id,'archive_sha256',saved.archive_sha256,'row_counts',saved.row_counts,'status',saved.status);
 end if;
 tables:=patni_admin.collect_rows(patni_admin.business_tables()||array['owner_config','launch_control','launch_checks','integration_status','tac_cache','lookup_requests','backup_runs']);
 select jsonb_object_agg(key,jsonb_array_length(value)) into counts from jsonb_each(tables);
 archive:=jsonb_build_object('version',2,'business_backup',public.service_backup(),'tables',tables,'source_ledger_epoch',epoch);
 insert into patni_admin.clean_start_backups(id,reason,row_counts,backup,new_ledger_epoch,status,archive_sha256,business_signature,source_ledger_epoch)
 values(request_id,trim(reason),counts,archive,gen_random_uuid(),'PREPARED',patni_admin.digest(archive),signature,epoch);
 return jsonb_build_object('backup_id',request_id,'archive_sha256',patni_admin.digest(archive),'row_counts',counts,'status','PREPARED','message','No business data changed. Export and restore-verify this backup before requesting reset approval');
end$$;
create or replace function patni_admin.export_fresh_start_backup(request_id uuid) returns jsonb
language sql stable set search_path=public,patni_admin as $$
 select jsonb_build_object('backup_id',id,'archive_sha256',archive_sha256,'row_counts',row_counts,'archive',backup) from patni_admin.clean_start_backups where id=request_id
$$;
create or replace function patni_admin.verify_fresh_start_backup(request_id uuid,receipt jsonb)
returns jsonb language plpgsql set search_path=public,patni_admin as $$
declare saved patni_admin.clean_start_backups%rowtype;begin
 perform pg_advisory_xact_lock(739241);select * into strict saved from patni_admin.clean_start_backups where id=request_id for update;
 if saved.status<>'PREPARED' or saved.business_signature<>patni_admin.business_signature() then raise exception 'Business records changed. Prepare and verify a new backup';end if;
 if receipt->>'backup_id' is distinct from request_id::text or receipt->>'archive_sha256' is distinct from saved.archive_sha256 or receipt->>'restore_verified' is distinct from 'true' or receipt->'restored_row_counts' is distinct from (select jsonb_object_agg(key,value) from jsonb_each(saved.row_counts) where key=any(patni_admin.business_tables())) then raise exception 'A successful isolated restore verification receipt matching this exported backup is required';end if;
 if patni_admin.digest(saved.backup)<>saved.archive_sha256 then raise exception 'Archive checksum mismatch';end if;
 update patni_admin.clean_start_backups set verified_at=now(),verification_receipt=receipt where id=request_id;
 return jsonb_build_object('backup_id',request_id,'backup_verified',true,'reset_executed',false);
end$$;
create or replace function patni_admin.clear_business_rows() returns void language plpgsql set search_path=public,patni_admin as $$
begin
 delete from stock_edit_audit where event_id is not null;
 delete from resale_items where id is not null;
 delete from obligations where id is not null;
 delete from handsets where imei is not null;
 delete from movements where id is not null;
 delete from journal where id is not null;
 delete from events where id is not null;
 delete from daily_closings where business_date is not null;
 delete from closing_audit where id is not null;
 delete from opening_runs where id is not null;
 delete from launch_audit where id is not null;
end$$;
create or replace function patni_admin.execute_fresh_start(request_id uuid,confirmation text)
returns jsonb language plpgsql set search_path=public,patni_admin as $$
declare saved patni_admin.clean_start_backups%rowtype; epoch uuid;begin
 if confirmation is distinct from 'I APPROVE RESET ALL PATNI BUSINESS DATA TO ZERO' then raise exception 'Separate final owner confirmation is required; no data changed';end if;
 perform pg_advisory_xact_lock(739241);select * into strict saved from patni_admin.clean_start_backups where id=request_id for update;
 if saved.status='COMPLETED' then return jsonb_build_object('already_completed',true,'backup_id',request_id,'message','No new records changed');end if;
 if saved.status<>'PREPARED' or saved.verified_at is null or saved.verification_receipt->>'restore_verified' is distinct from 'true' then raise exception 'Export and restore-verify the prepared backup first';end if;
 perform patni_admin.require_known_schema();select ledger_epoch into strict epoch from launch_control where id=true for update;
 if saved.source_ledger_epoch is distinct from epoch or saved.business_signature<>patni_admin.business_signature() then raise exception 'Records or ledger changed since backup. Stop and prepare a new verified backup';end if;
 if patni_admin.digest(saved.backup)<>saved.archive_sha256 then raise exception 'Archive checksum mismatch';end if;
 perform patni_admin.clear_business_rows();
 insert into opening_runs(id,payload,actor) values(request_id,jsonb_build_object('confirmed',true,'business_date',business_date_at(now()),'wallets','[]'::jsonb,'handsets','[]'::jsonb,'balances','[]'::jsonb,'ledger_epoch',saved.new_ledger_epoch,'notes','Owner-approved zero opening'),null);
 update launch_control set ledger_epoch=saved.new_ledger_epoch,opening_complete=true where id=true;
 insert into launch_audit(action,details) values('FRESH_START',jsonb_build_object('backup_id',request_id,'archive_sha256',saved.archive_sha256,'ledger_epoch',saved.new_ledger_epoch,'prior_row_counts',saved.row_counts));
 update patni_admin.clean_start_backups set status='COMPLETED',completed_at=now(),post_reset_signature=patni_admin.business_signature() where id=request_id;
 return jsonb_build_object('already_completed',false,'backup_id',request_id,'ledger_epoch',saved.new_ledger_epoch,'business_totals','ZERO','message','Owner login, settings, integrations, schema and RLS preserved');
end$$;
-- Internal raw restore preserves immutable event identities and correction links.
create or replace function patni_admin.restore_business_rows(tables jsonb) returns void language plpgsql set search_path=public,patni_admin as $$
declare name text; column_row record; sequence_name text; maximum_id bigint; last_id bigint;begin
 foreach name in array patni_admin.business_tables() loop
  if jsonb_typeof(tables->name) is distinct from 'array' then raise exception 'Incomplete archive table: %',name;end if;
  execute format('insert into public.%I overriding system value select * from jsonb_populate_recordset(null::public.%I,$1)',name,name) using tables->name;
  for column_row in select column_name from information_schema.columns where table_schema='public' and table_name=name loop
   sequence_name:=pg_get_serial_sequence('public.'||name,column_row.column_name);
   if sequence_name is not null then
    execute format('select max(%I) from public.%I',column_row.column_name,name) into maximum_id;
    execute format('select last_value from %s',sequence_name) into last_id;
    if maximum_id is not null then perform setval(sequence_name::regclass,greatest(last_id,maximum_id),true);end if;
   end if;
  end loop;
 end loop;
end$$;
create or replace function patni_admin.restore_fresh_start(request_id uuid,confirmation text)
returns jsonb language plpgsql set search_path=public,patni_admin as $$
declare saved patni_admin.clean_start_backups%rowtype; epoch uuid:=gen_random_uuid();begin
 if confirmation is distinct from 'I APPROVE RESTORE PATNI PRE-RESET BACKUP' then raise exception 'Separate restore approval is required';end if;
 perform pg_advisory_xact_lock(739241);select * into strict saved from patni_admin.clean_start_backups where id=request_id for update;
 if saved.status='RESTORED' then return jsonb_build_object('already_restored',true,'backup_id',request_id);end if;
 if saved.status<>'COMPLETED' or saved.post_reset_signature is distinct from patni_admin.business_signature() or (select ledger_epoch from launch_control where id=true) is distinct from saved.new_ledger_epoch then raise exception 'New entries or ledger changes exist. Restore is blocked to preserve them; administrator recovery review is required';end if;
 if patni_admin.digest(saved.backup)<>saved.archive_sha256 then raise exception 'Archive checksum mismatch';end if;
 perform patni_admin.require_known_schema();perform patni_admin.clear_business_rows();perform patni_admin.restore_business_rows(saved.backup->'tables');
 if patni_admin.business_signature()<>saved.business_signature then raise exception 'Restored rows do not match the verified backup';end if;
 update launch_control set ledger_epoch=epoch,opening_complete=coalesce((saved.backup#>>'{tables,launch_control,0,opening_complete}')::boolean,true) where id=true;
 insert into launch_audit(action,details) values('FRESH_START_RESTORE',jsonb_build_object('backup_id',request_id,'ledger_epoch',epoch));
 update patni_admin.clean_start_backups set status='RESTORED',restored_at=now() where id=request_id;
 return jsonb_build_object('restored',true,'backup_id',request_id,'ledger_epoch',epoch,'message','Original business records restored in the SAME database; cached requests invalidated');
end$$;
-- Older shared files can no longer reset with an obsolete pre-filled phrase.
create or replace function patni_admin.clean_start_after_testing(request_id uuid,confirmation text)
returns jsonb language plpgsql as $$begin raise exception 'Legacy reset disabled. Prepare, export, restore-verify and separately approve a Fresh Start plan';end$$;
-- No browser/service-role path to the archive or maintenance functions.
do $$declare item record;begin
 for item in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='patni_admin' loop
  execute format('revoke execute on function %s from public,anon,authenticated,service_role',item.signature);
 end loop;
end$$;
