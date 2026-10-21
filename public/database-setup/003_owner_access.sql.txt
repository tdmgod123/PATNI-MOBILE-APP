-- Add confirmed email-code login and a simple owner-controlled startup.
-- Apply after 001 and 002 in the Supabase SQL Editor as administrator.
-- No business records, opening balances, RLS policies or verification results are deleted.
begin;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path=public as $$
  select exists(
    select 1 from public.owner_config c
    join auth.users u on u.id=auth.uid()
    where lower(u.email)=lower(c.email)
      and u.email_confirmed_at is not null
      and u.raw_app_meta_data->>'provider' in ('google','email')
      and (c.owner_id is null or c.owner_id=u.id)
  )
$$;

create or replace function public.require_owner() returns void
language plpgsql security definer set search_path=public as $$
begin
  if not public.is_owner() then
    raise exception 'Only the authorized, verified owner may access business records';
  end if;
end
$$;

alter table public.launch_control
  add column if not exists owner_start_available boolean not null default true;

create or replace function public.owner_start_shop(confirmed boolean)
returns jsonb language plpgsql security definer set search_path=public as $$
declare c public.launch_control%rowtype;
begin
  perform public.require_owner();
  perform pg_advisory_xact_lock(739241);
  if confirmed is distinct from true then
    raise exception 'The owner must confirm starting shop setup';
  end if;
  select * into strict c from public.launch_control where id=true for update;
  if not c.owner_start_available then
    raise exception 'Owner startup has been disabled by the project administrator';
  end if;
  if exists(select event_id from public.journal group by event_id having sum(amount)<>0) then
    raise exception 'Accounting records need review: an unbalanced transaction was found';
  end if;
  if exists(
    select 1 from pg_class t join pg_namespace n on n.oid=t.relnamespace
    where n.nspname='public' and t.relkind='r'
      and t.relname in ('owner_config','events','handsets','obligations','movements',
        'journal','tac_cache','daily_closings','backup_runs','closing_audit',
        'lookup_requests','launch_control','launch_checks','launch_audit',
        'opening_runs','integration_status','resale_items')
      and not t.relrowsecurity
  ) then
    raise exception 'Restore the owner-only database RLS policies before starting';
  end if;
  if not c.trading_enabled then
    update public.launch_control
      set trading_enabled=true, activated_at=coalesce(activated_at,now()) where id=true;
    insert into public.launch_audit(action,details)
      values('OWNER_START',jsonb_build_object(
        'actor',auth.uid(),
        'opening_required',not c.opening_complete,
        'verification_results_unchanged',true,
        'unverified_services',(select coalesce(jsonb_agg(code order by code),'[]'::jsonb)
          from public.launch_checks where not passed)
      ));
  end if;
  return (select to_jsonb(l) from public.launch_control l where id=true);
end
$$;

revoke execute on function public.owner_start_shop(boolean) from public,anon,authenticated;
grant execute on function public.owner_start_shop(boolean) to authenticated;
-- Keep 002's accounting gate: opening balances must still be explicitly confirmed.
-- Keep every existing RLS policy, IMEI constraint, atomic posting and restore safeguard.
commit;
