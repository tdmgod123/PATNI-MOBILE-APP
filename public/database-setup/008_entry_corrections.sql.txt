-- Audited Edit/Remove and explicit wallet corrections. Does NOT reset business data.
begin;
do $$begin
 if to_regprocedure('public._post_v7(jsonb,uuid,timestamp with time zone,boolean)') is null then
  alter function public._post(jsonb,uuid,timestamptz,boolean) rename to _post_v7;
 end if;
end$$;
revoke execute on function public._post_v7(jsonb,uuid,timestamptz,boolean) from public,anon,authenticated;
create or replace function public._post(p jsonb,e uuid,t timestamptz,restoring boolean default false)
returns uuid language plpgsql security definer set search_path=public as $$
declare k text:=p->>'kind';d date;original events%rowtype;h handsets%rowtype;
 undo_id uuid:=md5(e::text||'/undo')::uuid;new_id uuid:=md5(e::text||'/new')::uuid;
 undo jsonb;replacement jsonb;current_balance numeric;desired numeric;delta numeric;head uuid;group_id uuid;
begin
 perform pg_advisory_xact_lock(739241);
 if exists(select 1 from events where id=e) then
  if (select payload from events where id=e)<>p then raise exception 'Retry key was already used for different data';end if;return e;
 end if;
 if p ? 'correction_group' then
  group_id:=(p->>'correction_group')::uuid;
  if not exists(select 1 from events where id=group_id and kind in ('amend','remove'))
   or e not in (md5(group_id::text||'/undo')::uuid,md5(group_id::text||'/new')::uuid) then raise exception 'Invalid correction reference';end if;
 end if;
 if k='reverse' and exists(select 1 from events where id=(p->>'event_id')::uuid and kind in ('amend','remove')) then raise exception 'Open the linked corrected entry rather than reversing an audit marker';end if;
 if k not in ('amend','remove','wallet_adjustment') then return _post_v7(p,e,t,restoring);end if;
 d:=coalesce(nullif(p->>'business_date','')::date,business_date_at(t));
 if not restoring and (t>now()+interval '5 minutes' or d>(now() at time zone 'Asia/Karachi')::date) then raise exception 'Future correction dates are not allowed';end if;
 if not restoring and ((t at time zone 'Asia/Karachi')::time between '01:00' and '11:59:59.999999' or d<>business_date_at(t)) and coalesce((p->>'date_confirmed')::boolean,false)=false then raise exception 'Confirm the correction business date';end if;
 if exists(select 1 from daily_closings where business_date=d) then raise exception 'Business day is closed. Reopen it before correcting entries';end if;
 if length(trim(coalesce(p->>'reason','')))<5 then raise exception 'Enter a correction reason of at least 5 characters';end if;
 if jsonb_array_length(coalesce(p->'payments','[]'))>0 then raise exception 'Use the replacement entry payment fields';end if;
 insert into events(id,kind,business_date,occurred_at,payload,actor) values(e,k,d,t,p,auth.uid());
 if k='wallet_adjustment' then
  if p->>'account' not in ('Cash','Bank','Easypaisa','JazzCash','Other') or p->>'account' is null then raise exception 'Choose a valid payment account';end if;
  desired:=(p->>'target_balance')::numeric;
  if desired is null or desired::text in ('NaN','Infinity','-Infinity') or desired<>round(desired,2) then raise exception 'Enter a valid actual balance with at most two decimals';end if;
  select coalesce(sum(amount),0) into current_balance from movements where account=p->>'account';
  if (p->>'expected_balance')::numeric is distinct from current_balance then raise exception 'Account changed on another device. Refresh and review the actual balance';end if;
  delta:=desired-current_balance;
  if delta=0 then raise exception 'The account already has that balance';end if;
  insert into movements(event_id,account,amount,party,title) values(e,p->>'account',delta,p->>'party','Balance correction: '||(p->>'reason'));
  perform _journal(e,'Wallet:'||(p->>'account'),delta);perform _journal(e,'Equity / balance correction',-delta);
 else
  select * into strict original from events where id=(p->>'event_id')::uuid for update;
  if original.reversed_by is not null or original.kind in ('reverse','amend','remove','restock','stock_edit') then raise exception 'This history entry is protected; select its active original transaction';end if;
  if p->'expected_payload' is distinct from original.payload then raise exception 'Entry changed. Refresh and review your correction';end if;
  if d<original.business_date then raise exception 'Correction cannot precede the original transaction';end if;
  if k='amend' then
   replacement:=p->'replacement';
   if jsonb_typeof(replacement) is distinct from 'object' or replacement->>'kind' is distinct from original.kind then raise exception 'Keep the original transaction type';end if;
   if original.kind not in ('sale','expense','balance','opening_balance','opening','opening_wallet','item_purchase','transfer','settle','pending') then raise exception 'Use Edit piece for handset acquisition details';end if;
   if replacement->>'imei' is distinct from original.payload->>'imei' or replacement->>'balance_id' is distinct from original.payload->>'balance_id' then raise exception 'Handset and linked balance identities cannot be changed';end if;
   replacement:=(replacement-'correction_group')||jsonb_build_object('business_date',d,'date_confirmed',true,'correction_group',e,'correction_of',original.id,'correction_reason',p->>'reason');
  end if;
  if original.kind='pending' then
   select * into strict h from handsets where imei=original.payload->>'imei' for update;
   select id into head from events where payload->>'imei'=h.imei and kind in ('pending','sale','restock') order by seq desc limit 1;
   if h.status<>'PENDING' or head<>original.id then raise exception 'Only the current pending handover can be edited or removed';end if;
   undo:=jsonb_build_object('kind','restock','imei',h.imei,'business_date',d,'date_confirmed',true,'correction_group',e,'reason',p->>'reason');
  else
   undo:=jsonb_build_object('kind','reverse','event_id',original.id,'business_date',d,'date_confirmed',true,'correction_group',e,'reason',p->>'reason');
  end if;
  perform _post(undo,undo_id,t,restoring);
  if original.kind='pending' then update events set reversed_by=undo_id where id=original.id;end if;
  if k='amend' then perform _post(replacement,new_id,t,restoring);end if;
 end if;
 if (select coalesce(sum(amount),0) from journal where event_id=e)<>0 then raise exception 'Unbalanced correction';end if;
 return e;
end$$;
revoke execute on function public._post(jsonb,uuid,timestamptz,boolean) from public,anon,authenticated;
-- Correction children remain in immutable history. Cashbook presents their net
-- account adjustment, preventing an edit from inventing a second full payment.
create or replace function public._effective_money()
returns table(event_id uuid,account text,amount numeric,party text,title text,opening boolean)
language sql stable set search_path=public as $$
 select coalesce((e.payload->>'correction_group')::uuid,e.id),m.account,sum(m.amount),
  coalesce(parent.payload#>>'{replacement,party}',max(m.party)),
  case when parent.id is not null then 'Correction: '||(parent.payload->>'reason') else max(m.title) end,
  bool_and(m.opening)
 from movements m join events e on e.id=m.event_id left join events parent on parent.id=(e.payload->>'correction_group')::uuid
 group by coalesce((e.payload->>'correction_group')::uuid,e.id),m.account,parent.id,parent.payload
 having sum(m.amount)<>0
$$;
revoke execute on function public._effective_money() from public,anon,authenticated;
create or replace function public.day_summary(d date) returns jsonb language sql stable security definer set search_path=public as $$
 select jsonb_build_object(
 'sales',coalesce((select -sum(j.amount) from journal j join events e on e.id=j.event_id where e.business_date=d and j.account='Revenue'),0),
 'cost',coalesce((select sum(j.amount) from journal j join events e on e.id=j.event_id where e.business_date=d and j.account='Cost of goods sold'),0),
 'expenses',coalesce((select sum(j.amount) from journal j join events e on e.id=j.event_id where e.business_date=d and j.account='Operating expenses'),0),
 'opening_cash',coalesce((select sum(m.amount) from _effective_money() m join events e on e.id=m.event_id where (e.business_date<d or (m.opening and e.business_date=d)) and m.account='Cash'),0),
 'cash_in',coalesce((select sum(m.amount) from _effective_money() m join events e on e.id=m.event_id where e.business_date=d and m.account='Cash' and m.amount>0 and not m.opening),0),
 'cash_out',coalesce((select -sum(m.amount) from _effective_money() m join events e on e.id=m.event_id where e.business_date=d and m.account='Cash' and m.amount<0 and not m.opening),0))
$$;
alter table public.launch_control add column if not exists entry_corrections_available boolean not null default true;
commit;
