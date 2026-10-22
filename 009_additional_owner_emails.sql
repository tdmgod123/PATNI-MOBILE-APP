-- Additional explicitly authorized emails share this ONE shop. No records are reset.
begin;
alter table public.owner_config add column if not exists additional_owner_emails text[] not null default '{}';
create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path=public as $$
 select exists(
  select 1 from public.owner_config c join auth.users u on u.id=auth.uid()
  where u.email_confirmed_at is not null
   and u.raw_app_meta_data->>'provider' in ('google','email')
   and (
    (lower(u.email)=lower(c.email) and (c.owner_id is null or c.owner_id=u.id))
    or lower(u.email)=any(c.additional_owner_emails)
   )
 )
$$;
-- Existing policies/RPCs call is_owner(); table writes remain administrator-only.
commit;
