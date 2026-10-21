-- PATNI MOBILE ZONE — opening save / safe-update compatibility repair.
-- Run only this file in Supabase SQL Editor after the installed schema migrations.
-- Preserves all business data, pending request UUIDs, RLS, grants and accounting checks.
-- Does not disable safe-update protection or mark any request successfully saved.
-- CREATE OR REPLACE preserves existing function permissions. Safe to apply again.
begin;

-- post_opening_batch: restrict the singleton update to its existing id=true row.
create or replace function public.post_opening_batch(p jsonb,request_id uuid) returns uuid language plpgsql security definer set search_path=public as $$declare c launch_control%rowtype;x jsonb;v jsonb;i int:=0;d date;child uuid;n numeric;begin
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
 insert into opening_runs(id,payload,actor) values(request_id,p,auth.uid());update launch_control set opening_complete=true where id=true;
 insert into launch_audit(action,details) values('OPENING',jsonb_build_object('batch_id',request_id,'event_count',i));return request_id;end$$;

-- update_settings: restrict the singleton update to its existing id=true row.
create or replace function public.update_settings(p jsonb) returns void language plpgsql security definer set search_path=public as $$begin perform require_owner(); insert into closing_audit(business_date,action,reason,actor) select business_date_at(now()),'SETTINGS',jsonb_build_object('old_business_name',business_name,'new_business_name',p->>'business_name')::text,auth.uid() from owner_config; update owner_config set business_name=coalesce(nullif(p->>'business_name',''),business_name) where id=true; end$$;

-- activate_production: restrict the singleton update to its existing id=true row.
create or replace function public.activate_production() returns void language plpgsql security definer set search_path=public as $$begin
 perform pg_advisory_xact_lock(739241);
 if exists(select 1 from launch_checks where not passed or verified_at<now()-interval '30 days') then raise exception 'All real-service checks must pass before activation';end if;
 if not exists(select 1 from backup_runs where status='SUCCESS' and checksum is not null and created_at>now()-interval '2 days') then raise exception 'A recent verified off-site backup is required';end if;
 if exists(select event_id from journal group by event_id having sum(amount)<>0) then raise exception 'Journal health check failed';end if;
 if not exists(select 1 from owner_config where email !~ 'example[.]invalid$' and email like '%@%') then raise exception 'Configure the real owner';end if;
 update launch_control set trading_enabled=true,activated_at=now() where id=true;insert into launch_audit(action,details) values('ACTIVATE','{}');end$$;

-- restore_backup: restrict the singleton update to its existing id=true row.
create or replace function public.restore_backup(b jsonb) returns integer language plpgsql security definer set search_path=public as $$declare n int;x jsonb;begin perform require_owner();perform pg_advisory_xact_lock(739241);if exists(select 1 from opening_runs) then raise exception 'Restore requires an empty database, including opening setup';end if;n:=_restore_backup_v1(b);
for x in select value from jsonb_array_elements(coalesce(b->'opening_runs','[]')) loop insert into opening_runs(id,payload,recorded_at,actor) values((x->>'id')::uuid,x->'payload',(x->>'recorded_at')::timestamptz,(x->>'actor')::uuid);end loop;
for x in select value from jsonb_array_elements(coalesce(b->'launch_audit','[]')) loop insert into launch_audit(at,action,details) values((x->>'at')::timestamptz,x->>'action',x->'details');end loop;
update launch_control set opening_complete=exists(select 1 from events) or exists(select 1 from opening_runs),trading_enabled=false where id=true;
insert into launch_audit(action,details) values('RESTORE',jsonb_build_object('event_count',n,'trading_enabled',false));return n;end$$;

commit;
