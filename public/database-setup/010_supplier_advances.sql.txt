-- Link an existing paid supplier advance to a new handset receipt. NO data reset.
begin;
do $$begin
 if to_regprocedure('public._post_v8(jsonb,uuid,timestamp with time zone,boolean)') is null then
  if to_regprocedure('public._post_v7(jsonb,uuid,timestamp with time zone,boolean)') is null then raise exception 'Apply migration 008 before supplier advances';end if;
  alter function public._post(jsonb,uuid,timestamptz,boolean) rename to _post_v8;
 end if;
end$$;
revoke execute on function public._post_v8(jsonb,uuid,timestamptz,boolean) from public,anon,authenticated;
create or replace function public._post(p jsonb,e uuid,t timestamptz,restoring boolean default false)
returns uuid language plpgsql security definer set search_path=public as $$
declare k text:=p->>'kind';a obligations%rowtype;original events%rowtype;target events%rowtype;
 allocation numeric;cash_paid numeric;cost numeric;receipt_date date;target_id uuid;result uuid;
 edit_target jsonb;phone handsets%rowtype;
begin
 perform pg_advisory_xact_lock(739241);
 if exists(select 1 from events where id=e) then
  if (select payload from events where id=e)<>p then raise exception 'Retry key was already used for different data';end if;return e;
 end if;
 if p ? 'advance_amount' and not p ? 'advance_id' then raise exception 'Select the recorded supplier advance';end if;
 if p ? 'advance_id' and k<>'stock' then raise exception 'Supplier advance applies only when receiving new stock';end if;
 if k='balance' and p->>'purpose'='supplier_advance' and
  (p->>'direction' is distinct from 'RECEIVABLE' or p->>'move_money' is distinct from 'true') then
  raise exception 'Supplier advance must record the actual money paid as a receivable';
 end if;
 if k='stock' and p ? 'advance_id' then
  if p->>'on_credit' is distinct from 'true' then raise exception 'Record the remaining supplier payable when applying an advance';end if;
  allocation:=(p->>'advance_amount')::numeric;cost:=(p->>'cost')::numeric;
  if allocation is null or allocation::text in ('NaN','Infinity','-Infinity') or allocation<=0 or allocation<>round(allocation,2) then raise exception 'Advance applied must be positive with at most two decimals';end if;
  select * into strict original from events where id=(p->>'advance_id')::uuid for update;
  select * into strict a from obligations where id=original.id for update;
  if original.reversed_by is not null or original.kind<>'balance' or a.direction<>'RECEIVABLE' or original.payload->>'move_money' is distinct from 'true' then raise exception 'Select an active advance that was actually paid';end if;
  if lower(trim(coalesce(p->>'party','')))<>lower(trim(a.party)) then raise exception 'Supplier must match the recorded advance party';end if;
  receipt_date:=coalesce(nullif(p->>'business_date','')::date,business_date_at(t));
  if receipt_date<original.business_date then raise exception 'Stock receipt cannot precede the advance';end if;
  select coalesce(sum((x->>'amount')::numeric),0) into cash_paid from jsonb_array_elements(coalesce(p->'payments','[]')) x;
  if allocation>a.amount-a.settled then raise exception 'Advance exceeds the remaining supplier advance';end if;
  if allocation+cash_paid>cost then raise exception 'Advance plus new payment exceeds purchase cost';end if;
  result:=_post_v8(p,e,t,restoring);
  -- The stock receipt already posted Inventory / Payable and only genuinely new money.
  update obligations set amount=amount-allocation where id=e;
  update obligations set settled=settled+allocation where id=a.id;
  perform _journal(e,'Payable',allocation);perform _journal(e,'Receivable',-allocation);
  return result;
 end if;
 if k='stock_edit' and p->'changes' ? 'supplier' then
  for edit_target in select value from jsonb_array_elements(p->'targets') loop
   select * into strict phone from handsets where imei=edit_target->>'imei';
   if exists(select 1 from events where id=phone.acquired_event and payload ? 'advance_id') and
    lower(trim(coalesce(p#>>'{changes,supplier}','')))<>lower(trim(coalesce(phone.supplier,''))) then
    raise exception 'Supplier is linked to a paid advance; review that allocation before changing the party';
   end if;
  end loop;
 end if;
 if k='reverse' then
  target_id:=(p->>'event_id')::uuid;select * into strict target from events where id=target_id;
  if target.kind='balance' and exists(select 1 from events x where x.kind='stock' and x.payload->>'advance_id'=target_id::text and x.reversed_by is null) then raise exception 'Reverse the linked stock receipt before reversing this supplier advance';end if;
  if target.kind='stock' and target.payload ? 'advance_id' then
   result:=_post_v8(p,e,t,restoring);
   update obligations set settled=settled-(target.payload->>'advance_amount')::numeric where id=(target.payload->>'advance_id')::uuid;
   return result;
  end if;
 end if;
 return _post_v8(p,e,t,restoring);
end$$;
revoke execute on function public._post(jsonb,uuid,timestamptz,boolean) from public,anon,authenticated;
alter table public.launch_control add column if not exists supplier_advances_available boolean not null default true;
commit;
