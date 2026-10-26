-- Non-destructive; apply after 011. No production execution by this package.
begin;
do $$begin
 if to_regprocedure('public._post_v11(jsonb,uuid,timestamp with time zone,boolean)') is null then
  if to_regprocedure('public._post_v10(jsonb,uuid,timestamp with time zone,boolean)') is null then raise exception 'Apply 011 first';end if;
  alter function public._post(jsonb,uuid,timestamptz,boolean) rename to _post_v11;
 end if;
end$$;
revoke execute on function public._post_v11(jsonb,uuid,timestamptz,boolean) from public,anon,authenticated;
do $$declare definition text;begin
 select pg_get_functiondef('public._post_v8(jsonb,uuid,timestamptz,boolean)'::regprocedure) into definition;
 definition:=replace(definition,$needle$'pending','money')$needle$,$needle$'pending','money','settle_batch')$needle$);
 execute definition;
end$$;
-- Rewrite only structured IMEI fields; notes and amounts are never changed.
create or replace function public._imei_reference(v jsonb,old_value text,new_value text) returns jsonb
language plpgsql immutable set search_path=public as $$
declare result jsonb; entry record;begin
 if jsonb_typeof(v)='object' then
  result:='{}';for entry in select key,value from jsonb_each(v) loop
   result:=result||jsonb_build_object(entry.key,case when entry.key in ('imei','related_imei') and entry.value=to_jsonb(old_value) then to_jsonb(new_value) else _imei_reference(entry.value,old_value,new_value) end);
  end loop;return result;
 elsif jsonb_typeof(v)='array' then return coalesce((select jsonb_agg(_imei_reference(x,old_value,new_value) order by ord) from jsonb_array_elements(v) with ordinality as a(x,ord)),'[]');
 else return v;end if;
end$$;
revoke execute on function public._imei_reference(jsonb,text,text) from public,anon,authenticated;
create or replace function public._active_balance(v uuid) returns uuid
language plpgsql stable set search_path=public as $$
declare next_id uuid; seen uuid[]:='{}';begin
 loop
  if v=any(seen) then raise exception 'Invalid balance correction cycle';end if;seen:=array_append(seen,v);
  select md5(parent.id::text||'/new')::uuid into next_id from events old
   join events undo on undo.id=old.reversed_by join events parent on parent.id=(undo.payload->>'correction_group')::uuid
   where old.id=v and parent.kind='amend';
  if next_id is null then return v;end if;v:=next_id;
 end loop;
end$$;
revoke execute on function public._active_balance(uuid) from public,anon,authenticated;
-- Sold purchase corrections also restate cost of goods on the sale's own day.
do $patch$declare definition text;begin
 select pg_get_functiondef('public._edit_handset(uuid,jsonb,jsonb,timestamp with time zone,text)'::regprocedure) into definition;
 if position('stock_cost_adjustment' in definition)=0 then
 definition:=replace(definition,'paid numeric; delta numeric; debt numeric; vendor text;','paid numeric; delta numeric; debt numeric; vendor text; sale_day date; cost_event uuid;');
 definition:=replace(definition,$needle$h.status not in ('AVAILABLE','PENDING')$needle$,$needle$h.status not in ('AVAILABLE','PENDING','SOLD')$needle$);
 definition:=replace(definition,'update handsets set brand=', $body$
 if h.status='SOLD' and delta<>0 then
  select business_date into strict sale_day from events where id=h.sold_event;
  if exists(select 1 from daily_closings where business_date=sale_day) then raise exception 'Reopen the sale day before correcting a sold phone purchase cost';end if;
  cost_event:=md5(e::text||'/sale-cost/'||h.acquired_event::text)::uuid;
  insert into events(id,kind,business_date,occurred_at,payload,actor) values(cost_event,'stock_cost_adjustment',sale_day,t,jsonb_build_object('kind','stock_cost_adjustment','stock_edit',e,'sale_id',h.sold_event,'imei',h.imei,'delta',delta,'business_date',sale_day),auth.uid());
  perform _journal(cost_event,'Cost of goods sold',delta);perform _journal(cost_event,'Inventory',-delta);
 end if;
 update handsets set brand=$body$);
 end if;
 execute definition;
end$patch$;
create or replace function public._post(p jsonb,e uuid,t timestamptz,restoring boolean default false)
returns uuid language plpgsql security definer set search_path=public as $$
declare k text:=p->>'kind'; d date; original events%rowtype; a jsonb; o obligations%rowtype; n numeric; paid numeric; result uuid; phone handsets%rowtype; before_refs jsonb; linked_paid numeric:=0; active_id uuid; old_id uuid;
begin
 perform pg_advisory_xact_lock(739241);
 if exists(select 1 from events where id=e) then
  if (select case when kind='imei_correction' then payload-'reference_before' else payload end from events where id=e)<>(p-'reference_before') then raise exception 'Retry key was already used for different data';end if;return e;
 end if;
 if p ? 'correction_group' then
  if not exists(select 1 from events where id=(p->>'correction_group')::uuid and kind in ('amend','remove')) or e not in (md5((p->>'correction_group')||'/undo')::uuid,md5((p->>'correction_group')||'/new')::uuid) then raise exception 'Invalid correction reference';end if;
 end if;
 if not restoring and k='stock_edit' and p->'changes' ? 'cost' then
  if exists(select 1 from jsonb_array_elements(p->'targets') target join handsets h on h.imei=target->>'imei' join events acquisition on acquisition.id=h.acquired_event where acquisition.business_date is distinct from (p->>'business_date')::date) then raise exception 'Correct purchase cost on its original business date. Select purchases from the same day';end if;
 end if;
 if k='imei_correction' then
  if not restoring and p ? 'reference_before' then raise exception 'Audit values are assigned by the server';end if;
  if p->>'new_imei' is null or not valid_imei(p->>'new_imei') or p->>'new_imei'=p->>'imei' or length(trim(coalesce(p->>'reason','')))<5 then raise exception 'Enter a different valid IMEI and a correction reason';end if;
  select * into strict phone from handsets where acquired_event=(p->>'acquired_event')::uuid for update;
  if phone.status='REVERSED' then raise exception 'Select active inventory';end if;
  if not restoring and (phone.imei is distinct from p->>'imei' or phone.last_edit_event::text is distinct from p->>'expected_last_edit') then raise exception 'Phone changed. Refresh before correcting IMEI';end if;
  d:=(select business_date from events where id=phone.acquired_event);
  if (p->>'business_date')::date is distinct from d then raise exception 'Use the original purchase date for an IMEI correction';end if;
  if exists(select 1 from daily_closings where business_date=d) then raise exception 'Reopen the original purchase day before correcting';end if;
  if exists(select 1 from handsets where imei=p->>'new_imei' and acquired_event<>phone.acquired_event) then raise exception 'This IMEI is already in stock. No records changed';end if;
  if not restoring then
   select coalesce(jsonb_agg(jsonb_build_object('id',id,'payload',payload)),'[]') into before_refs from events where payload<>_imei_reference(payload,p->>'imei',p->>'new_imei');
   p:=p||jsonb_build_object('reference_before',before_refs);
  end if;
  -- A backup already contains the corrected structured references. Replaying
  -- this audit event must not change amounts, event IDs or payment allocations.
  update events set payload=_imei_reference(payload,p->>'imei',p->>'new_imei') where kind<>'imei_correction' and payload<>_imei_reference(payload,p->>'imei',p->>'new_imei');
  update stock_edit_audit set imei=case when imei=p->>'imei' then p->>'new_imei' else imei end,before_values=_imei_reference(before_values,p->>'imei',p->>'new_imei'),after_values=_imei_reference(after_values,p->>'imei',p->>'new_imei') where imei=p->>'imei';
  update handsets set imei=p->>'new_imei' where acquired_event=phone.acquired_event;
  insert into events(id,kind,business_date,occurred_at,payload,actor) values(e,k,d,t,p,auth.uid());return e;
 end if;
 -- Corrections belong to the source business date; occurred_at remains the audit timestamp.
 -- Store exactly the caller's request, including its retry identity.
 if k in ('amend','remove') then
  select * into strict original from events where id=(p->>'event_id')::uuid;
  if not restoring and (p->>'business_date')::date is distinct from original.business_date then raise exception 'Use the original business date for an incorrect-entry correction. A real refund uses History reversal';end if;
 end if;
 -- Keep genuine recoveries attached across a source correction. Their immutable
 -- event IDs, payment dates and payloads remain unchanged; resolve the active debt.
 if k='amend' and original.kind in ('sale','expense','balance','opening_balance','item_purchase') then
  select settled into linked_paid from obligations where id=original.id;
  linked_paid:=coalesce(linked_paid,0);
  if linked_paid>0 then
   if p#>>'{replacement,party}' is distinct from original.payload->>'party' or p#>>'{replacement,direction}' is distinct from original.payload->>'direction' then raise exception 'Correct linked recoveries before changing the person or direction';end if;
   update obligations set settled=0 where id=original.id;
  end if;
 end if;
 if k='settle' and p ? 'balance_id' then
  active_id:=_active_balance((p->>'balance_id')::uuid);
  if active_id<>(p->>'balance_id')::uuid then
   select * into strict o from obligations where id=active_id for update;
   d:=coalesce(nullif(p->>'business_date','')::date,business_date_at(t));
   if exists(select 1 from events where id=active_id and (reversed_by is not null or business_date>d)) then raise exception 'Select an active outstanding balance';end if;
   if exists(select 1 from daily_closings where business_date=d) then raise exception 'Reopen the payment business day first';end if;
   if not restoring and (d>(now() at time zone 'Asia/Karachi')::date or t>now()+interval '5 minutes') then raise exception 'Future payments are not allowed';end if;
   if not restoring and (d<>business_date_at(t) or (t at time zone 'Asia/Karachi')::time between '01:00' and '11:59:59.999999') and p->>'date_confirmed' is distinct from 'true' then raise exception 'Confirm the business date';end if;
   insert into events(id,kind,business_date,occurred_at,payload,actor) values(e,k,d,t,p,auth.uid());
   paid:=_payments(e,p,case when o.direction='RECEIVABLE' then 1 else -1 end);
   if paid<=0 or paid>o.amount-o.settled then raise exception 'Payment exceeds remaining balance';end if;
   update obligations set settled=settled+paid where id=active_id;
   perform _journal(e,case when o.direction='RECEIVABLE' then 'Receivable' else 'Payable' end,case when o.direction='RECEIVABLE' then -paid else paid end);return e;
  end if;
 end if;
 if k='balance' and p->>'move_money' is distinct from 'true' then
  if coalesce(p->>'related_imei','')<>'' and exists(select 1 from obligations b join events x on x.id=b.id where x.reversed_by is null and b.amount>b.settled and b.direction=p->>'direction' and x.payload->>'imei'=p->>'related_imei') then raise exception 'An outstanding balance already exists for this IMEI. Use the linked record';end if;
 end if;
 if k='settle_batch' then
  d:=coalesce(nullif(p->>'business_date','')::date,business_date_at(t));n:=(p->>'amount')::numeric;
  if n is null or n<=0 or n::text in ('NaN','Infinity','-Infinity') or n<>round(n,2) then raise exception 'Enter a positive payment with at most two decimals';end if;
  if p->>'direction' is null or p->>'direction' not in ('IN','OUT') or length(trim(coalesce(p->>'party','')))=0 then raise exception 'Choose person and payment direction';end if;
  if not restoring and (t>now()+interval '5 minutes' or d>(now() at time zone 'Asia/Karachi')::date) then raise exception 'Future payments are not allowed';end if;
  if not restoring and (d<>business_date_at(t) or (t at time zone 'Asia/Karachi')::time between '01:00' and '11:59:59.999999') and p->>'date_confirmed' is distinct from 'true' then raise exception 'Confirm the business date';end if;
  if exists(select 1 from daily_closings where business_date=d) then raise exception 'Business day is closed; reopen before posting or correcting';end if;
  if jsonb_typeof(p->'allocations') is distinct from 'array' or jsonb_array_length(p->'allocations')=0 then raise exception 'Select outstanding records';end if;
  if (select count(*)<>count(distinct x->>'balance_id') from jsonb_array_elements(p->'allocations') x) then raise exception 'Duplicate allocation';end if;
  if (select sum((x->>'amount')::numeric) from jsonb_array_elements(p->'allocations') x) is distinct from n then raise exception 'Allocations must equal the actual payment';end if;
  if p ? 'correction_group' and (not exists(select 1 from events where id=(p->>'correction_group')::uuid and kind='amend') or e<>md5((p->>'correction_group')||'/new')::uuid) then raise exception 'Invalid correction reference';end if;
  insert into events(id,kind,business_date,occurred_at,payload,actor) values(e,k,d,t,p,auth.uid());
  for a in select * from jsonb_array_elements(p->'allocations') loop
   select * into strict o from obligations where id=_active_balance((a->>'balance_id')::uuid) for update;
   if o.direction<>(case when p->>'direction'='IN' then 'RECEIVABLE' else 'PAYABLE' end) or lower(trim(o.party))<>lower(trim(p->>'party')) then raise exception 'Allocation must match the person and direction';end if;
   if exists(select 1 from events where id=o.id and (reversed_by is not null or business_date>d or payload->>'owner_funded'='true')) then raise exception 'Select an active balance created on or before the payment date';end if;
   paid:=(a->>'amount')::numeric;
   if paid is null or paid<=0 or paid<>round(paid,2) or paid::text in ('NaN','Infinity','-Infinity') or paid>o.amount-o.settled then raise exception 'Payment exceeds remaining balance or has invalid precision';end if;
   update obligations set settled=settled+paid where id=o.id;
  end loop;
  paid:=_payments(e,p,case when p->>'direction'='IN' then 1 else -1 end);
  if paid<>n then raise exception 'Actual payments must equal allocation total';end if;
  perform _journal(e,case when p->>'direction'='IN' then 'Receivable' else 'Payable' end,case when p->>'direction'='IN' then -n else n end);
  return e;
 end if;
 if k='reverse' and exists(select 1 from events where id=(p->>'event_id')::uuid and kind='imei_correction') then raise exception 'Use another IMEI correction to amend this identity audit';end if;
 if k='reverse' then
  select * into strict original from events where id=(p->>'event_id')::uuid;
  if original.kind='settle_batch' then
   d:=coalesce(nullif(p->>'business_date','')::date,business_date_at(t));
   if original.reversed_by is not null or length(trim(coalesce(p->>'reason','')))<5 then raise exception 'Select an active payment and enter a reason';end if;
   if d<original.business_date or (not restoring and d>(now() at time zone 'Asia/Karachi')::date) then raise exception 'Invalid reversal date';end if;
   if not restoring and (d<>business_date_at(t) or (t at time zone 'Asia/Karachi')::time between '01:00' and '11:59:59.999999') and p->>'date_confirmed' is distinct from 'true' then raise exception 'Confirm the business date';end if;
   if exists(select 1 from daily_closings where business_date=d) then raise exception 'Reopen the business day first';end if;
   insert into events(id,kind,business_date,occurred_at,payload,actor) values(e,k,d,t,p,auth.uid());
   for a in select * from jsonb_array_elements(original.payload->'allocations') loop
    update obligations set settled=settled-(a->>'amount')::numeric where id=_active_balance((a->>'balance_id')::uuid);
   end loop;
   insert into journal(event_id,account,amount) select e,account,-amount from journal where event_id=original.id;
   insert into movements(event_id,account,amount,party,title,opening) select e,account,-amount,party,'Refund: '||title,opening from movements where event_id=original.id;
   update events set reversed_by=e where id=original.id;return e;
  end if;
 end if;
 if k='reverse' and original.kind='settle' then
  old_id:=(original.payload->>'balance_id')::uuid;active_id:=_active_balance(old_id);
 end if;
 result:=_post_v11(p,e,t,restoring);
 if k='reverse' and original.kind='sale' then
  select coalesce(sum(j.amount),0) into paid from journal j join events x on x.id=j.event_id where x.kind='stock_cost_adjustment' and x.payload->>'sale_id'=original.id::text and j.account='Cost of goods sold';
  perform _journal(e,'Cost of goods sold',-paid);perform _journal(e,'Inventory',paid);
 end if;
 if k='amend' and linked_paid>0 then
  active_id:=md5(e::text||'/new')::uuid;
  select * into o from obligations where id=active_id;
  if o.id is null or o.amount<linked_paid then raise exception 'Correct linked recoveries first: the corrected unpaid amount is less than recovered payments';end if;
  update obligations set settled=linked_paid where id=active_id;
 end if;
 if k='reverse' and original.kind='settle' and active_id<>old_id then
  select sum(abs(amount)) into paid from movements where event_id=original.id;
  update obligations set settled=settled-paid where id=active_id;
  update obligations set settled=amount where id=old_id;
 end if;
 return result;
end$$;
revoke execute on function public._post(jsonb,uuid,timestamptz,boolean) from public,anon,authenticated;
alter table public.launch_control add column if not exists outstanding_management_available boolean not null default true;
create or replace function public._correction_root(v uuid) returns uuid
language plpgsql stable set search_path=public as $$
declare parent_id uuid; seen uuid[]:='{}';begin
 loop
  if v=any(seen) then raise exception 'Invalid correction cycle';end if;seen:=array_append(seen,v);
  select (p.payload->>'event_id')::uuid into parent_id from events x join events p on p.id=(x.payload->>'correction_group')::uuid where x.id=v;
  if parent_id is null then return v;end if;v:=parent_id;
 end loop;
end$$;
revoke execute on function public._correction_root(uuid) from public,anon,authenticated;
create or replace function public._effective_money()
returns table(event_id uuid,account text,amount numeric,party text,title text,opening boolean)
language sql stable set search_path=public as $$
 with source as (
 select m.*,case when e.payload ? 'correction_group' then
  case when root.business_date=e.business_date then root.id else (e.payload->>'correction_group')::uuid end else e.id end as source_id
 from movements m join events e on e.id=m.event_id join events root on root.id=_correction_root(e.id))
 select source_id,account,sum(amount),max(party),max(title),bool_and(opening) from source group by source_id,account having sum(amount)<>0
$$;
revoke execute on function public._effective_money() from public,anon,authenticated;
commit;
