-- PATNI MOBILE ZONE: audited stock edits. Apply AFTER migration 006.
-- Use the combined stock-and-payment update if 006 has not yet been installed.
-- No existing stock is reset and no payment is automatically posted.
begin;
alter table public.handsets add column if not exists asking_price numeric(16,2) check(asking_price>0);
alter table public.handsets add column if not exists last_edit_event uuid references public.events(id);
-- A corrected supplier liability may settle to zero; ordinary new balances remain positive.
alter table public.obligations drop constraint if exists obligations_amount_check;
alter table public.obligations add constraint obligations_amount_check check(amount>=0);
create table if not exists public.stock_edit_audit(
 event_id uuid not null references public.events(id),imei text not null,
 before_values jsonb not null,after_values jsonb not null,reason text not null,
 at timestamptz not null,actor uuid,primary key(event_id,imei));
alter table public.stock_edit_audit enable row level security;
drop policy if exists owner_read on public.stock_edit_audit;
create policy owner_read on public.stock_edit_audit for select to authenticated using(public.is_owner());
revoke all on public.stock_edit_audit from public,anon,authenticated;
grant select on public.stock_edit_audit to authenticated;
-- Private helpers used only by the owner-authorized transactional event poster.
create or replace function public._editable_handset_values(v jsonb) returns jsonb
language sql immutable set search_path=public as $$
select jsonb_build_object('brand',v->'brand','model',v->'model','storage',v->'storage',
 'color',v->'color','supplier',v->'supplier','condition',v->'condition','notes',v->'notes',
 'purchase_ref',v->'purchase_ref','cost',v->'cost','asking_price',v->'asking_price')
$$;
create or replace function public._edit_handset(e uuid,target jsonb,changes jsonb,t timestamptz,reason text)
returns void language plpgsql set search_path=public as $$
declare h handsets%rowtype; original events%rowtype; o obligations%rowtype;
 before_row jsonb; after_row jsonb; new_values jsonb; new_cost numeric; rate numeric;
 paid numeric; delta numeric; debt numeric; vendor text;
begin
 select * into strict h from handsets where imei=target->>'imei' for update;
 if h.status not in ('AVAILABLE','PENDING') then raise exception 'Only available or pending stock can be edited; review sold phone history separately';end if;
 if (target#>>'{expected,acquired_event}') is distinct from h.acquired_event::text
 or (target#>>'{expected,last_edit_event}') is distinct from h.last_edit_event::text
 or (target#>>'{expected,status}') is distinct from h.status
 or (target#>>'{expected,cost}')::numeric is distinct from h.cost then
  raise exception 'Stock changed on another device. Reload current values and review your edit';end if;
 if jsonb_typeof(changes) is distinct from 'object' or changes='{}'::jsonb
 or exists(select 1 from jsonb_object_keys(changes) k where k not in
 ('brand','model','storage','color','supplier','condition','notes','purchase_ref','cost','asking_price')) then
  raise exception 'Choose supported stock fields to edit';end if;
 before_row:=to_jsonb(h);new_values:=_editable_handset_values(before_row)||changes;
 if length(trim(coalesce(new_values->>'brand','')))=0 or length(trim(coalesce(new_values->>'model','')))=0
 or length(trim(coalesce(new_values->>'storage','')))=0 then raise exception 'Brand, model and storage are required';end if;
 new_cost:=(new_values->>'cost')::numeric;rate:=(new_values->>'asking_price')::numeric;
 if new_cost is null or new_cost::text in ('NaN','Infinity','-Infinity') or new_cost<=0 or new_cost<>round(new_cost,2) then raise exception 'Purchase cost must be positive with at most two decimals';end if;
 if rate is not null and (rate::text in ('NaN','Infinity','-Infinity') or rate<=0 or rate<>round(rate,2)) then raise exception 'Expected selling price must be blank or a positive PKR amount';end if;
 select * into strict original from events where id=h.acquired_event;
 if original.reversed_by is not null then raise exception 'The stock acquisition was reversed';end if;
 if (select business_date from events where id=e)<original.business_date then raise exception 'Stock edit date cannot precede acquisition';end if;
 select coalesce(sum(-m.amount),0) into paid from movements m join events x on x.id=m.event_id
 where x.id=h.acquired_event or (x.kind='settle' and x.payload->>'balance_id'=h.acquired_event::text and x.reversed_by is null);
 if new_cost<paid then raise exception 'Purchase cost cannot be lower than the payments already recorded. Correct or refund the payment first';end if;
 delta:=new_cost-h.cost;
 select * into o from obligations where id=h.acquired_event for update;
 vendor:=nullif(trim(coalesce(new_values->>'supplier','')),'');
 if coalesce((original.payload->>'on_credit')::boolean,false) and original.kind='stock' then
  if o.id is not null then
   debt:=o.amount+delta;
   if debt<o.settled then raise exception 'Correct supplier payments before lowering this cost';end if;
   if debt>o.settled and vendor is null then raise exception 'Supplier name is required while a payable remains';end if;
   update obligations set amount=debt,party=coalesce(vendor,party) where id=h.acquired_event;
  elsif new_cost>paid then
   if vendor is null then raise exception 'Enter the supplier name for the additional payable';end if;
   perform _obligation(h.acquired_event,'PAYABLE',jsonb_build_object('party',vendor,'title',coalesce(original.payload->>'title','Stock purchase correction')),new_cost-paid);
  end if;
  perform _journal(e,'Inventory',delta);perform _journal(e,'Payable',-delta);
 else
  perform _journal(e,'Inventory',delta);perform _journal(e,'Opening equity / unallocated acquisition',-delta);
 end if;
 update handsets set brand=trim(new_values->>'brand'),model=trim(new_values->>'model'),storage=trim(new_values->>'storage'),
  color=nullif(new_values->>'color',''),supplier=vendor,condition=nullif(new_values->>'condition',''),
  notes=nullif(new_values->>'notes',''),purchase_ref=nullif(new_values->>'purchase_ref',''),cost=new_cost,
  asking_price=rate,last_edit_event=e where imei=h.imei;
 select to_jsonb(x) into after_row from handsets x where imei=h.imei;
 insert into stock_edit_audit(event_id,imei,before_values,after_values,reason,at,actor)
 values(e,h.imei,before_row,after_row,reason,t,auth.uid());
end$$;
revoke execute on function public._editable_handset_values(jsonb),public._edit_handset(uuid,jsonb,jsonb,timestamptz,text) from public,anon,authenticated;

create or replace function public._post(p jsonb,e uuid,t timestamptz,restoring boolean default false) returns uuid language plpgsql security definer set search_path=public as $$
declare k text:=p->>'kind'; d date; h handsets%rowtype; o obligations%rowtype; prev events%rowtype; n numeric:=coalesce((p->>'amount')::numeric,(p->>'cost')::numeric,0); paid numeric:=0; target uuid; item record; bal numeric; acquisition events%rowtype; total_cost numeric; already_paid numeric; edit_target jsonb; audit_row stock_edit_audit%rowtype; head uuid;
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
 elsif k='stock_edit' then
  if length(trim(coalesce(p->>'reason','')))<5 then raise exception 'Enter an edit reason of at least 5 characters';end if;
  if jsonb_array_length(coalesce(p->'payments','[]'))>0 then raise exception 'A stock edit cannot include payments; use Record payment';end if;
  if jsonb_typeof(p->'targets') is distinct from 'array' or jsonb_array_length(p->'targets') not between 1 and 1000 then raise exception 'Select between 1 and 1000 handsets';end if;
  if (select count(*) from jsonb_array_elements(p->'targets'))<>(select count(distinct value->>'imei') from jsonb_array_elements(p->'targets')) then raise exception 'A handset can only appear once in a stock edit';end if;
  for edit_target in select value from jsonb_array_elements(p->'targets') order by value->>'imei' loop
   perform _edit_handset(e,edit_target,p->'changes',t,p->>'reason');
  end loop;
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
 elsif k='settle' and p->>'purchase_payment'='true' then
  if p->>'payment_confirmed' is distinct from 'true' then raise exception 'Confirm that this purchase payment actually happened';end if;
  target:=(p->>'balance_id')::uuid;select * into strict acquisition from events where id=target for update;
  if acquisition.kind not in ('stock','item_purchase') or acquisition.reversed_by is not null then raise exception 'Select an active recorded purchase; opening stock is not a new purchase';end if;
  if d<acquisition.business_date then raise exception 'Purchase payment date cannot precede the purchase';end if;
  if (p->>'imei') is distinct from (acquisition.payload->>'imei') then raise exception 'Payment IMEI does not match the recorded purchase';end if;
  if acquisition.kind='stock' then select cost into strict total_cost from handsets where acquired_event=acquisition.id;else total_cost:=(acquisition.payload->>'amount')::numeric;end if;
  select coalesce(sum(-m.amount),0) into already_paid from movements m join events x on x.id=m.event_id
    where x.id=target or (x.kind='settle' and x.payload->>'balance_id'=target::text and x.reversed_by is null);
  select * into o from obligations where id=target for update;
  if found then
    if o.direction<>'PAYABLE' then raise exception 'This purchase has an invalid supplier balance';end if;
    p:=jsonb_set(p,'{party}',to_jsonb(o.party));
  elsif coalesce((acquisition.payload->>'on_credit')::boolean,false) and total_cost>already_paid then
    raise exception 'Supplier payable is missing; review the original purchase before paying';
  elsif length(trim(coalesce(acquisition.payload->>'party','')))>0 then
    p:=jsonb_set(p,'{party}',acquisition.payload->'party');
  end if;
  paid:=_payments(e,p,-1);
  if paid<>n then raise exception 'Purchase payment amount must match its account payments';end if;
  if paid<=0 or paid>total_cost-already_paid then raise exception 'Payment exceeds the remaining purchase amount or is zero';end if;
  if o.id is not null then
    if paid>o.amount-o.settled then raise exception 'Payment exceeds the remaining supplier payable';end if;
    update obligations set settled=settled+paid where id=target;
    perform _journal(e,'Payable',paid);
  else
    -- Original stock receipt was recorded without supplier credit or payment.
    -- Allocate only the actual new payment; do not create a purchase or expense.
    perform _journal(e,'Opening equity / unallocated acquisition',paid);
  end if;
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
  if prev.kind in ('stock','item_purchase') and exists(select 1 from events x where x.kind='settle' and x.payload->>'balance_id'=target::text and x.reversed_by is null) then raise exception 'Reverse linked purchase payments first';end if;
  if prev.kind in ('stock','opening_stock') and exists(select 1 from stock_edit_audit a join events x on x.id=a.event_id where x.kind='stock_edit' and x.reversed_by is null and a.before_values->>'acquired_event'=target::text) then raise exception 'Reverse related stock edits first';end if;
  if prev.kind='stock_edit' then
   for audit_row in select * from stock_edit_audit where event_id=target order by imei loop
    select x.id into head from stock_edit_audit a join events x on x.id=a.event_id where a.imei=audit_row.imei and x.kind='stock_edit' and x.reversed_by is null order by x.seq desc limit 1;
    if head is distinct from target then raise exception 'Reverse the newest stock edit first';end if;
    select * into strict h from handsets where imei=audit_row.imei;
    perform _edit_handset(e,jsonb_build_object('imei',h.imei,'expected',jsonb_build_object('acquired_event',h.acquired_event,'last_edit_event',h.last_edit_event,'status',h.status,'cost',h.cost)),_editable_handset_values(audit_row.before_values),t,p->>'reason');
   end loop;
   if not exists(select 1 from stock_edit_audit where event_id=target) then raise exception 'Stock edit audit is missing';end if;
   update events set reversed_by=e where id=target;
   if (select coalesce(sum(amount),0) from journal where event_id=e)<>0 then raise exception 'Unbalanced stock edit reversal';end if;
   return e;
  end if;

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

create or replace function public.snapshot() returns jsonb language plpgsql security definer set search_path=public as $$begin perform require_owner();return _snapshot_v1()||jsonb_build_object('launch',(select to_jsonb(c) from launch_control c),'integrations',(select to_jsonb(i) from integration_status i),'launch_checks',(select jsonb_agg(c order by code) from launch_checks c),'opening_runs',(select coalesce(jsonb_agg(r),'[]') from opening_runs r),'launch_audit',(select coalesce(jsonb_agg(a order by id),'[]') from launch_audit a),'stock_edits',(select coalesce(jsonb_agg(a order by at,event_id,imei),'[]') from stock_edit_audit a));end$$;
alter table public.launch_control add column if not exists stock_edit_available boolean not null default true;
commit;
