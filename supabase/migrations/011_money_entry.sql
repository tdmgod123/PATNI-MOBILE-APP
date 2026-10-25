-- Non-destructive Money Entry and owner-funded receipts. Apply after 010.
begin;
do $$begin
 if to_regprocedure('public._post_v10(jsonb,uuid,timestamp with time zone,boolean)') is null then
  if to_regprocedure('public._post_v8(jsonb,uuid,timestamp with time zone,boolean)') is null then raise exception 'Apply migration 010 first';end if;
  alter function public._post(jsonb,uuid,timestamptz,boolean) rename to _post_v10;
 end if;
end$$;
revoke execute on function public._post_v10(jsonb,uuid,timestamptz,boolean) from public,anon,authenticated;
-- Extend the existing audited correction handler; do not replace its accounting rules.
do $$declare definition text;begin
 select pg_get_functiondef('public._post_v8(jsonb,uuid,timestamptz,boolean)'::regprocedure) into definition;
 if position($needle$'transfer','settle','pending','money'$needle$ in definition)=0 then
  if position($needle$'transfer','settle','pending'$needle$ in definition)=0 then raise exception 'Unexpected correction handler; review migration 008';end if;
  definition:=replace(definition,$needle$'transfer','settle','pending'$needle$,$needle$'transfer','settle','pending','money'$needle$);
  execute definition;
 end if;
end$$;
create or replace function public._post(p jsonb,e uuid,t timestamptz,restoring boolean default false)
returns uuid language plpgsql security definer set search_path=public as $$
declare k text:=p->>'kind';d date;n numeric;paid numeric;sign integer;result uuid;original jsonb;phone handsets%rowtype;edit_event events%rowtype;
begin
 perform pg_advisory_xact_lock(739241);
 if exists(select 1 from events where id=e) then
  if (select payload from events where id=e)<>p then raise exception 'Retry key was already used for different data';end if;return e;
 end if;
 if p ? 'entry_time' and coalesce(p->>'entry_time','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'Choose a valid time';end if;
 if p->>'owner_funded'='true' then
  if k<>'stock' or p->>'on_credit' is distinct from 'false' or p ? 'advance_id' or jsonb_array_length(coalesce(p->'payments','[]'))>0 then raise exception 'Owner-funded stock cannot include shop payments, supplier debt or an advance';end if;
 end if;
 if k='stock' and p->>'shop_stock'='true' and p->>'stock_type'='BOX PACK' then
  if jsonb_array_length(coalesce(p->'payments','[]'))>0 then raise exception 'Pay suppliers through Money Entry after recording stock';end if;
  if p->>'owner_funded' is distinct from 'true' and p->>'on_credit' is distinct from 'true' then raise exception 'Record the supplier payable or select Owner Funded';end if;
 end if;
 if k='settle' and exists(select 1 from events where id=(p->>'balance_id')::uuid and payload->>'owner_funded'='true') then raise exception 'The owner already paid for this stock. Do not pay it again from shop money';end if;
 if k='money' then
  d:=coalesce(nullif(p->>'business_date','')::date,business_date_at(t));n:=(p->>'amount')::numeric;
  if n is null or n<=0 or n::text in ('NaN','Infinity','-Infinity') or n<>round(n,2) then raise exception 'Enter a positive amount with at most two decimals';end if;
  if p->>'direction' not in ('IN','OUT') or p->>'direction' is null or length(trim(coalesce(p->>'party','')))=0 or length(trim(coalesce(p->>'title','')))=0 then raise exception 'Choose direction, person and reason';end if;
  if p ? 'cost' or p ? 'advance_id' then raise exception 'Use Stock In for purchases';end if;
  if not restoring and (t>now()+interval '5 minutes' or d>(now() at time zone 'Asia/Karachi')::date) then raise exception 'Future dates are not allowed';end if;
  if not restoring and ((t at time zone 'Asia/Karachi')::time between '01:00' and '11:59:59.999999' or d<>business_date_at(t)) and coalesce((p->>'date_confirmed')::boolean,false)=false then raise exception 'Confirm the business date';end if;
  if exists(select 1 from daily_closings where business_date=d) then raise exception 'Business day is closed; reopen before correcting entries';end if;
  if p ? 'correction_group' and (not exists(select 1 from events where id=(p->>'correction_group')::uuid and kind='amend') or e<>md5((p->>'correction_group')||'/new')::uuid) then raise exception 'Invalid correction reference';end if;
  insert into events(id,kind,business_date,occurred_at,payload,actor) values(e,k,d,t,p,auth.uid());
  sign:=case when p->>'direction'='IN' then 1 else -1 end;
  paid:=_payments(e,p,sign);if paid<>n then raise exception 'Actual payment must equal the money entry amount';end if;
  perform _journal(e,'Owner equity / other non-trading movements',-sign*n);
  return e;
 end if;
 if k='remove' then
  select payload into original from events where id=(p->>'event_id')::uuid and kind in ('stock','opening_stock');
  if original is not null then
   select * into strict phone from handsets where imei=original->>'imei';
   if phone.status<>'AVAILABLE' then raise exception 'Return the pending phone or cancel its sale before deleting stock';end if;
   loop
    select x.* into edit_event from events x join stock_edit_audit a on a.event_id=x.id
     where a.imei=phone.imei and x.kind='stock_edit' and x.reversed_by is null order by x.seq desc limit 1;
    exit when not found;
    if jsonb_array_length(edit_event.payload->'targets')<>1 then raise exception 'This phone belongs to a shared stock correction. Review its History before deleting; other phones will not be changed';end if;
    perform _post(jsonb_build_object('kind','reverse','event_id',edit_event.id,'reason',p->>'reason','business_date',coalesce(nullif(p->>'business_date','')::date,business_date_at(t)),'date_confirmed',true),md5(e::text||'/stock-edit/'||edit_event.id::text)::uuid,t,restoring);
   end loop;
  end if;
 end if;
 result:=_post_v10(p,e,t,restoring);
 if k='stock' and p->>'owner_funded'='true' then
  update journal set account='Owner funded inventory' where event_id=e and account='Opening equity / unallocated acquisition';
 end if;
 return result;
end$$;
revoke execute on function public._post(jsonb,uuid,timestamptz,boolean) from public,anon,authenticated;
alter table public.launch_control add column if not exists money_entry_available boolean not null default true;
commit;
