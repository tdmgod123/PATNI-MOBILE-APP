-- Administrator-only maintenance. This file INSTALLS helpers, but does not reset data.
-- The schema is private; it must never be added to Data API exposed schemas.
create schema if not exists patni_admin;
revoke all on schema patni_admin from public,anon,authenticated;
create table if not exists patni_admin.clean_start_backups(
  id uuid primary key,
  created_at timestamptz not null default now(),
  reason text not null,
  row_counts jsonb not null,
  backup jsonb not null,
  new_ledger_epoch uuid not null
);
alter table patni_admin.clean_start_backups enable row level security;
revoke all on table patni_admin.clean_start_backups from public,anon,authenticated;

create or replace function patni_admin.clean_start_after_testing(request_id uuid,confirmation text)
returns jsonb language plpgsql set search_path=public,patni_admin as $$
declare
  saved jsonb; counts jsonb:='{}'; all_rows jsonb:='{}'; rows jsonb;
  table_name text; epoch uuid:=gen_random_uuid();
  config public.launch_control%rowtype;
begin
  if confirmation is distinct from 'RESET TEST ENTRIES TO ZERO' then
    raise exception 'This operation requires the explicit clean-start phrase';
  end if;
  if request_id is null then raise exception 'A durable reset request ID is required';end if;
  perform pg_advisory_xact_lock(739241);
  if exists(select 1 from patni_admin.clean_start_backups where id=request_id) then
    return jsonb_build_object('already_completed',true,'backup_id',request_id,
      'message','This reset request already ran. No records were changed.');
  end if;
  select * into strict config from public.launch_control where id=true for update;
  if not exists(select 1 from public.owner_config where id=true and email like '%@%' and email !~ 'example[.]invalid$') then
    raise exception 'Configure the real shop owner before maintenance';
  end if;
  -- Take BOTH replayable business backup and full row copies before deleting anything.
  -- No server API keys or SMTP secrets are stored in these business tables.
  foreach table_name in array array[
    'owner_config','events','handsets','obligations','movements','journal',
    'tac_cache','daily_closings','backup_runs','closing_audit','lookup_requests',
    'launch_control','launch_checks','launch_audit','opening_runs','integration_status','resale_items','stock_edit_audit'
  ] loop
    if to_regclass('public.'||table_name) is null then continue;end if;
    execute format('select coalesce(jsonb_agg(to_jsonb(t)),''[]''::jsonb) from public.%I t',table_name) into rows;
    all_rows:=all_rows||jsonb_build_object(table_name,rows);
    counts:=counts||jsonb_build_object(table_name,jsonb_array_length(rows));
  end loop;
  saved:=jsonb_build_object('version',1,'business_backup',public.service_backup(),'tables',all_rows);
  insert into patni_admin.clean_start_backups(id,reason,row_counts,backup,new_ledger_epoch)
    values(request_id,'Owner requested all checked test entries reset to zero before real stock entry',counts,saved,epoch);
  -- Explicit tables and predicates only. No CASCADE, schema drop or identity reset.
  -- A foreign-key failure involving any unknown table rolls back the whole operation.
  if to_regclass('public.stock_edit_audit') is not null then execute 'delete from public.stock_edit_audit where event_id is not null';end if;
  delete from public.resale_items where id is not null;
  delete from public.obligations where id is not null;
  delete from public.handsets where imei is not null;
  delete from public.movements where id is not null;
  delete from public.journal where id is not null;
  delete from public.events where id is not null;
  delete from public.daily_closings where business_date is not null;
  delete from public.closing_audit where id is not null;
  delete from public.opening_runs where id is not null;
  delete from public.launch_audit where id is not null;
  -- The owner explicitly requested every opening account, stock and debt at zero.
  -- Record that zero opening once; it creates no financial event or money movement.
  insert into public.opening_runs(id,payload,actor) values(request_id,
    jsonb_build_object('confirmed',true,'business_date',public.business_date_at(now()),
      'wallets','[]'::jsonb,'handsets','[]'::jsonb,'balances','[]'::jsonb,
      'ledger_epoch',epoch,'notes','Zero opening requested by owner after testing'),null);
  update public.launch_control set ledger_epoch=epoch,trading_enabled=true,opening_complete=true,
    activated_at=now() where id=true;
  insert into public.launch_audit(action,details) values('CLEAN_START',
    jsonb_build_object('backup_id',request_id,'ledger_epoch',epoch,
      'source','Project administrator SQL Editor; owner request',
      'opening_accounts','All explicitly reset to zero','prior_row_counts',counts));
  return jsonb_build_object('already_completed',false,'backup_id',request_id,'prior_row_counts',counts,
    'ledger_epoch',epoch,'message','Business entries reset to zero; owner login and settings preserved.');
end
$$;
revoke execute on function patni_admin.clean_start_after_testing(uuid,text) from public,anon,authenticated;
