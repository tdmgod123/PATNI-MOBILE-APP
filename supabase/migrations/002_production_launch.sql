-- Apply this upgrade atomically. Existing business records are never deleted.
begin;
-- Upgrade only: never delete existing events or recreate a production schema.
create table public.launch_control(id boolean primary key default true check(id), environment text not null default 'PRODUCTION' check(environment in ('PRODUCTION','STAGING')), trading_enabled boolean not null default false, opening_complete boolean not null default false, activated_at timestamptz);
insert into public.launch_control(id,opening_complete) select true,exists(select 1 from events);
create table public.launch_checks(code text primary key,label text not null,passed boolean not null default false,evidence text,verified_at timestamptz);
insert into public.launch_checks(code,label) values
('google_owner','Real authorized Google sign-in'),('unauthorized_denied','Different Google account denied'),('persistence','Saved record survives refresh and Chrome restart'),('second_device','Same cloud records on a second device'),('imei_live','Real provider lookup and cache verified'),('scanner_chromeos','Physical USB scanner verified on Chromebook'),('accounting_suite','Critical transactions and accounting verified in staging'),('exports','Detailed Excel and PDF exports verified'),('backup_restore','Real backup restored and reconciled in staging'),('scheduled_backup','Scheduled closing and off-site backup delivery verified');
create table public.launch_audit(id bigint generated always as identity primary key,at timestamptz not null default now(),action text not null,details jsonb not null);
create table public.opening_runs(id uuid primary key,payload jsonb not null,recorded_at timestamptz not null default now(),actor uuid);
alter table public.movements add column opening boolean not null default false;
do $$declare t text;begin foreach t in array array['launch_control','launch_checks','launch_audit','opening_runs'] loop execute format('alter table public.%I enable row level security',t);execute format('create policy owner_read on public.%I for select to authenticated using (public.is_owner())',t);execute format('grant select on public.%I to authenticated',t);end loop;end$$;
create or replace function public._post(p jsonb,e uuid,t timestamptz,restoring boolean default false) returns uuid language plpgsql security definer set search_path=public as $$
declare k text:=p->>'kind'; d date; h handsets%rowtype; o obligations%rowtype; prev events%rowtype; n numeric:=coalesce((p->>'amount')::numeric,(p->>'cost')::numeric,0); paid numeric:=0; target uuid; item record; bal numeric;
begin
 perform pg_advisory_xact_lock(739241); -- serialize writes, restore, backup, and closing for a one-owner shop
 if p->>'kind' not in ('stock','opening_stock') and p ? 'cost' then raise exception 'Cost is only accepted for stock acquisition'; end if; if exists(select 1 from events where id=e) then if (select payload from events where id=e)<>p then raise exception 'Retry key was already used for different data'; end if; return e; end if;
 if t>now()+interval '5 minutes' and not restoring then raise exception 'Future transaction time is not allowed'; end if;
 d:=coalesce(nullif(p->>'business_date','')::date,public.business_date_at(t));
 if not restoring and d>(now() at time zone 'Asia/Karachi')::date then raise exception 'Future business dates are not allowed'; end if; if not restoring and ((t at time zone 'Asia/Karachi')::time between '01:00' and '11:59:59.999999' or d<>public.business_date_at(t)) and coalesce((p->>'date_confirmed')::boolean,false)=false then raise exception 'Confirm the business date: shop is closed or date was changed'; end if;
 if exists(select 1 from daily_closings where business_date=d) then raise exception 'Business day is closed. Reopen with an audit reason before posting'; end if;
 if k in ('pending','restock') and jsonb_array_length(coalesce(p->'payments','[]'))>0 then raise exception 'Pending/restock cannot include payments'; end if; if k='balance' and coalesce((p->>'move_money')::boolean,false)=false and jsonb_array_length(coalesce(p->'payments','[]'))>0 then raise exception 'Opening balances cannot contain payments; select actual money movement'; end if; if n::text in ('NaN','Infinity','-Infinity') or n<0 or n<>round(n,2) then raise exception 'Invalid amount'; end if;
 insert into events(id,kind,business_date,occurred_at,payload,actor) values(e,k,d,t,p,auth.uid());
 if k in ('stock','opening_stock') then
  if n<=0 or n<>(p->>'cost')::numeric then raise exception 'Purchase cost must be positive and match the recorded acquisition'; end if; if length(trim(coalesce(p->>'storage','')))=0 then raise exception 'Storage is required'; end if;
  insert into handsets(imei,brand,model,storage,color,stock_type,cost,status,supplier,condition,notes,purchase_ref,acquired_event) values(p->>'imei',trim(p->>'brand'),trim(p->>'model'),p->>'storage',p->>'color',p->>'stock_type',n,'AVAILABLE',p->>'party',p->>'condition',p->>'notes',p->>'purchase_ref',e);
  if k='opening_stock' and (coalesce((p->>'on_credit')::boolean,false) or jsonb_array_length(coalesce(p->'payments','[]'))>0) then raise exception 'Opening stock must not contain purchase payments or supplier credit'; end if; perform _journal(e,'Inventory',n); paid:=_payments(e,p,-1); if paid>n then raise exception 'Payment exceeds purchase value'; end if;
  if coalesce((p->>'on_credit')::boolean,false) then perform _obligation(e,'PAYABLE',p,n-paid); perform _journal(e,'Payable',-(n-paid)); else perform _journal(e,'Opening equity / unallocated acquisition',-(n-paid)); end if;
 elsif k='sale' then
  select * into strict h from handsets where imei=p->>'imei' for update;
  if h.status not in ('AVAILABLE','PENDING') then raise exception 'Handset is not available for sale'; end if;
  if n<=0 then raise exception 'Sale amount must be positive'; end if;
  paid:=_payments(e,p,1); if paid>n then raise exception 'Payment exceeds sale amount'; end if;
  perform _journal(e,'Revenue',-n); perform _journal(e,'Cost of goods sold',h.cost); perform _journal(e,'Inventory',-h.cost); perform _journal(e,'Receivable',n-paid); perform _obligation(e,'RECEIVABLE',p,n-paid);
  update handsets set status='SOLD',sold_event=e,pending_party=null where imei=h.imei;
 elsif k in ('pending','restock') then
  select * into strict h from handsets where imei=p->>'imei' for update;
  if k='pending' and h.status='AVAILABLE' and length(trim(coalesce(p->>'party','')))>0 then update handsets set status='PENDING',pending_party=p->>'party' where imei=h.imei;
  elsif k='restock' and h.status='PENDING' then update handsets set status='AVAILABLE',pending_party=null where imei=h.imei;
  else raise exception 'Invalid pending/restock transition or missing party'; end if;
 elsif k='item_purchase' then
  if (p->>'quantity')::numeric is null or (p->>'quantity')::numeric<=0 or (p->>'quantity')::numeric<>trunc((p->>'quantity')::numeric) or (p->>'unit_cost')::numeric<=0 or (p->>'unit_cost')::numeric<>round((p->>'unit_cost')::numeric,2) or n<>((p->>'quantity')::numeric*(p->>'unit_cost')::numeric) then raise exception 'Enter a positive whole quantity, valid unit cost and matching total';end if;
  insert into resale_items(id,title,quantity,unit_cost,total_cost) values(e,p->>'title',(p->>'quantity')::int,(p->>'unit_cost')::numeric,n);
  perform _journal(e,'Other resale inventory',n);paid:=_payments(e,p,-1);if paid>n then raise exception 'Payment exceeds item purchase';end if;
  if coalesce((p->>'on_credit')::boolean,false) then perform _obligation(e,'PAYABLE',p,n-paid);perform _journal(e,'Payable',-(n-paid));else perform _journal(e,'Opening equity / unallocated acquisition',-(n-paid));end if;
 elsif k='expense' then
  if n<=0 then raise exception 'Expense must be positive'; end if;
  paid:=_payments(e,p,-1); if paid>n then raise exception 'Payment exceeds expense'; end if;
  perform _journal(e,'Operating expenses',n); perform _journal(e,'Payable',-(n-paid)); perform _obligation(e,'PAYABLE',p,n-paid);
 elsif k in ('balance','opening_balance') then
  if n<=0 then raise exception 'Balance must be positive'; end if; if k='opening_balance' and (coalesce((p->>'move_money')::boolean,false) or jsonb_array_length(coalesce(p->'payments','[]'))>0) then raise exception 'Opening debt cannot move money'; end if;
  perform _obligation(e,p->>'direction',p,n);
  if p->>'direction'='RECEIVABLE' then perform _journal(e,'Receivable',n); if coalesce((p->>'move_money')::boolean,false) then paid:=_payments(e,p,-1); if paid<>n then raise exception 'Advance payment must equal balance'; end if; else perform _journal(e,'Opening equity',-n); end if;
  else perform _journal(e,'Payable',-n); if coalesce((p->>'move_money')::boolean,false) then paid:=_payments(e,p,1); if paid<>n then raise exception 'Loan receipt must equal balance'; end if; else perform _journal(e,'Opening equity',n); end if; end if;
 elsif k='settle' then
  target:=(p->>'balance_id')::uuid; select * into strict o from obligations where id=target for update;
  if exists(select 1 from events where id=target and reversed_by is not null) then raise exception 'Balance was reversed'; end if;
  p:=jsonb_set(p,'{party}',to_jsonb(o.party)); paid:=_payments(e,p,case when o.direction='RECEIVABLE' then 1 else -1 end);
  if paid<=0 or paid>o.amount-o.settled then raise exception 'Payment exceeds outstanding balance or is zero'; end if;
  update obligations set settled=settled+paid where id=target; perform _journal(e,case when o.direction='RECEIVABLE' then 'Receivable' else 'Payable' end,case when o.direction='RECEIVABLE' then -paid else paid end);
 elsif k='transfer' then
  if n<=0 or p->>'from_account'=p->>'to_account' then raise exception 'Choose different accounts and a positive amount'; end if;
  paid:=_payments(e,jsonb_build_object('title',p->>'title','payments',jsonb_build_array(jsonb_build_object('account',p->>'from_account','amount',n))),-1);
  paid:=_payments(e,jsonb_build_object('title',p->>'title','payments',jsonb_build_array(jsonb_build_object('account',p->>'to_account','amount',n))),1);
 elsif k in ('opening','opening_wallet') then
  if n<=0 then raise exception 'Opening balance must be positive'; end if;
  paid:=_payments(e,p,1); if paid<>n then raise exception 'Opening amount mismatch'; end if; perform _journal(e,'Opening equity',-n); if k='opening_wallet' then update movements set opening=true where event_id=e; end if;
 elsif k='reverse' then
  if length(trim(coalesce(p->>'reason','')))<5 then raise exception 'Enter a reversal reason (at least 5 characters)'; end if;
  target:=(p->>'event_id')::uuid; select * into strict prev from events where id=target for update;
  if prev.reversed_by is not null or prev.kind in ('reverse','pending','restock') then raise exception 'Cannot reverse this event; use restock for pending phones'; end if;
  if exists(select 1 from obligations where id=target and settled>0) then raise exception 'Reverse related payments first'; end if;
  if prev.kind in ('stock','opening_stock') then select * into strict h from handsets where acquired_event=target for update; if h.status<>'AVAILABLE' then raise exception 'Restock or reverse sale first'; end if; update handsets set status='REVERSED' where imei=h.imei;
  elsif prev.kind='sale' then update handsets set status='AVAILABLE',sold_event=null,pending_party=null where sold_event=target;
  elsif prev.kind='item_purchase' then update resale_items set reversed=true where id=target; elsif prev.kind='settle' then select sum(abs(amount)) into bal from movements where event_id=target; update obligations set settled=settled-bal where id=(prev.payload->>'balance_id')::uuid;
  end if;
  update obligations set settled=amount where id=target;
  insert into journal(event_id,account,amount) select e,account,-amount from journal where event_id=target;
  insert into movements(event_id,account,amount,party,title,opening) select e,account,-amount,party,'Reversal: '||title,opening from movements where event_id=target;
  update events set reversed_by=e where id=target;
 else raise exception 'Unsupported event type: %',k;
 end if;
 if (select coalesce(sum(amount),0) from journal where event_id=e)<>0 then raise exception 'Unbalanced accounting transaction'; end if;
 return e;
end$$;

create or replace function public.post_event(p jsonb,request_id uuid) returns uuid language plpgsql security definer set search_path=public as $$declare c launch_control%rowtype;begin
 perform require_owner();perform pg_advisory_xact_lock(739241);select * into strict c from launch_control;
 if c.environment='PRODUCTION' and (not c.trading_enabled or not c.opening_complete) then raise exception 'Trading is locked until live checks and opening balances are completed';end if;
 if p->>'kind' like 'opening_%' then raise exception 'Use the dedicated opening-balance setup';end if;
 if p ? 'entry_origin' then raise exception 'Entry provenance is assigned by the server';end if; return _post(p,request_id,now(),false);end$$;
create function public.record_launch_check(check_code text,proof text,success boolean default true) returns void language plpgsql security definer set search_path=public as $$begin
 if length(trim(coalesce(proof,'')))<15 then raise exception 'Provide specific verification evidence, without secrets';end if;
 update launch_checks set passed=success,evidence=proof,verified_at=now() where code=check_code;if not found then raise exception 'Unknown launch check';end if;
 insert into launch_audit(action,details) values('CHECK',jsonb_build_object('code',check_code,'passed',success,'evidence',proof));
 update launch_control set trading_enabled=false where success=false;end$$;
create function public.activate_production() returns void language plpgsql security definer set search_path=public as $$begin
 perform pg_advisory_xact_lock(739241);
 if exists(select 1 from launch_checks where not passed or verified_at<now()-interval '30 days') then raise exception 'All real-service checks must pass before activation';end if;
 if not exists(select 1 from backup_runs where status='SUCCESS' and checksum is not null and created_at>now()-interval '2 days') then raise exception 'A recent verified off-site backup is required';end if;
 if exists(select event_id from journal group by event_id having sum(amount)<>0) then raise exception 'Journal health check failed';end if;
 if not exists(select 1 from owner_config where email !~ 'example[.]invalid$' and email like '%@%') then raise exception 'Configure the real owner';end if;
 update launch_control set trading_enabled=true,activated_at=now();insert into launch_audit(action,details) values('ACTIVATE','{}');end$$;
create function public.post_opening_batch(p jsonb,request_id uuid) returns uuid language plpgsql security definer set search_path=public as $$declare c launch_control%rowtype;x jsonb;v jsonb;i int:=0;d date;child uuid;n numeric;begin
 perform require_owner();perform pg_advisory_xact_lock(739241);
 if exists(select 1 from opening_runs where id=request_id) then if (select payload from opening_runs where id=request_id)<>p then raise exception 'Opening retry ID was used for different values';end if;return request_id;end if;
 select * into strict c from launch_control;if c.environment='PRODUCTION' and not c.trading_enabled then raise exception 'Opening entry is locked until critical live checks pass';end if;
 if c.opening_complete or exists(select 1 from events) then raise exception 'Opening setup requires an empty ledger and cannot overwrite records';end if;
 if p->>'confirmed' is distinct from 'true' then raise exception 'Explicitly confirm opening balances, including zero balances';end if;
 if (select count(*) from jsonb_array_elements(coalesce(p->'wallets','[]')))<>(select count(distinct value->>'account') from jsonb_array_elements(coalesce(p->'wallets','[]'))) then raise exception 'Each opening payment account must appear once';end if; if exists(select 1 from jsonb_array_elements(coalesce(p->'wallets','[]')) as wallet(value) where coalesce(wallet.value->>'account','') not in ('Cash','Bank','Easypaisa','JazzCash','Other')) then raise exception 'Unsupported opening payment account';end if;d:=(p->>'business_date')::date;if d is null or d>business_date_at(now()) then raise exception 'Choose a valid opening business date';end if;
 for x in select value from jsonb_array_elements(coalesce(p->'wallets','[]')) loop
 n:=(x->>'amount')::numeric;if n is null or n::text in ('NaN','Infinity','-Infinity') or n<0 or n<>round(n,2) then raise exception 'Opening wallet amounts must be non-negative PKR amounts';end if;
 if n>0 then i:=i+1;child:=md5(request_id::text||':'||i)::uuid;v:=jsonb_build_object('kind','opening_wallet','business_date',d,'date_confirmed',true,'entry_origin','OPENING','title','Opening '||(x->>'account')||' balance','amount',n,'payments',jsonb_build_array(x));perform _post(v,child,now(),false);end if;end loop;
 for x in select value from jsonb_array_elements(coalesce(p->'handsets','[]')) loop
 i:=i+1;child:=md5(request_id::text||':'||i)::uuid;v:=jsonb_build_object('kind','opening_stock','entry_origin','OPENING','business_date',d,'date_confirmed',true,'title','Opening inventory','imei',x->>'imei','brand',x->>'brand','model',x->>'model','storage',x->>'storage','color',x->>'color','cost',x->'cost','stock_type',x->>'stock_type','notes',x->>'notes');perform _post(v,child,now(),false);end loop;
 for x in select value from jsonb_array_elements(coalesce(p->'balances','[]')) loop
 i:=i+1;child:=md5(request_id::text||':'||i)::uuid;v:=jsonb_build_object('kind','opening_balance','entry_origin','OPENING','business_date',d,'date_confirmed',true,'direction',x->>'direction','party',x->>'party','title',coalesce(nullif(x->>'title',''),'Opening balance'),'amount',x->'amount','due_date',x->>'due_date','notes',x->>'notes','move_money',false);perform _post(v,child,now(),false);end loop;
 insert into opening_runs(id,payload,actor) values(request_id,p,auth.uid());update launch_control set opening_complete=true;
 insert into launch_audit(action,details) values('OPENING',jsonb_build_object('batch_id',request_id,'event_count',i));return request_id;end$$;
alter function public.snapshot() rename to _snapshot_v1;
create function public.snapshot() returns jsonb language plpgsql security definer set search_path=public as $$begin perform require_owner();return _snapshot_v1()||jsonb_build_object('launch',(select to_jsonb(c) from launch_control c),'integrations',(select to_jsonb(i) from integration_status i),'launch_checks',(select jsonb_agg(c order by code) from launch_checks c),'opening_runs',(select coalesce(jsonb_agg(r),'[]') from opening_runs r),'launch_audit',(select coalesce(jsonb_agg(a order by id),'[]') from launch_audit a));end$$;
create or replace function public.day_summary(d date) returns jsonb language sql stable security definer set search_path=public as $$select jsonb_build_object('sales',coalesce((select -sum(j.amount) from journal j join events e on e.id=j.event_id where e.business_date=d and j.account='Revenue'),0),'cost',coalesce((select sum(j.amount) from journal j join events e on e.id=j.event_id where e.business_date=d and j.account='Cost of goods sold'),0),'expenses',coalesce((select sum(j.amount) from journal j join events e on e.id=j.event_id where e.business_date=d and j.account='Operating expenses'),0),'opening_cash',coalesce((select sum(m.amount) from movements m join events e on e.id=m.event_id where (e.business_date<d or (m.opening and e.business_date=d)) and m.account='Cash'),0),'cash_in',coalesce((select sum(m.amount) from movements m join events e on e.id=m.event_id where e.business_date=d and m.account='Cash' and m.amount>0 and not m.opening),0),'cash_out',coalesce((select -sum(m.amount) from movements m join events e on e.id=m.event_id where e.business_date=d and m.account='Cash' and m.amount<0 and not m.opening),0))$$;
revoke execute on function public._snapshot_v1(),public.snapshot(),public.post_opening_batch(jsonb,uuid),public.record_launch_check(text,text,boolean),public.activate_production() from public,anon,authenticated;
grant execute on function public.snapshot(),public.post_opening_batch(jsonb,uuid) to authenticated;
grant execute on function public.record_launch_check(text,text,boolean),public.activate_production() to service_role;
grant usage,select on all sequences in schema public to service_role;
-- Recovery preserves opening provenance and audits, never the active launch permission.
alter function public.service_backup() rename to _service_backup_v1;
create function public.service_backup() returns jsonb language sql security definer set search_path=public as $$select _service_backup_v1()||jsonb_build_object('opening_runs',(select coalesce(jsonb_agg(r),'[]') from opening_runs r),'launch_audit',(select coalesce(jsonb_agg(a order by id),'[]') from launch_audit a))$$;
alter function public.restore_backup(jsonb) rename to _restore_backup_v1;
create function public.restore_backup(b jsonb) returns integer language plpgsql security definer set search_path=public as $$declare n int;x jsonb;begin perform require_owner();perform pg_advisory_xact_lock(739241);if exists(select 1 from opening_runs) then raise exception 'Restore requires an empty database, including opening setup';end if;n:=_restore_backup_v1(b);
for x in select value from jsonb_array_elements(coalesce(b->'opening_runs','[]')) loop insert into opening_runs(id,payload,recorded_at,actor) values((x->>'id')::uuid,x->'payload',(x->>'recorded_at')::timestamptz,(x->>'actor')::uuid);end loop;
for x in select value from jsonb_array_elements(coalesce(b->'launch_audit','[]')) loop insert into launch_audit(at,action,details) values((x->>'at')::timestamptz,x->>'action',x->'details');end loop;
update launch_control set opening_complete=exists(select 1 from events) or exists(select 1 from opening_runs),trading_enabled=false;
insert into launch_audit(action,details) values('RESTORE',jsonb_build_object('event_count',n,'trading_enabled',false));return n;end$$;
revoke execute on function public._service_backup_v1(),public.service_backup(),public._restore_backup_v1(jsonb),public.restore_backup(jsonb) from public,anon,authenticated;
grant execute on function public.service_backup() to service_role;
grant execute on function public.restore_backup(jsonb) to authenticated;
create table public.integration_status(id boolean primary key default true check(id),provider text not null,last_success timestamptz,remaining integer check(remaining>=0));
alter table public.integration_status enable row level security;
create policy owner_read on public.integration_status for select to authenticated using(public.is_owner());
grant select on public.integration_status to authenticated;
grant select,insert,update on public.integration_status to service_role;

create table public.resale_items(id uuid primary key references public.events,title text not null check(length(trim(title))>0),quantity integer not null check(quantity>0),unit_cost numeric(16,2) not null check(unit_cost>0),total_cost numeric(16,2) not null check(total_cost=unit_cost*quantity),reversed boolean not null default false);
alter table public.resale_items enable row level security;
create policy owner_read on public.resale_items for select to authenticated using(public.is_owner());
grant select on public.resale_items to authenticated;

commit;
