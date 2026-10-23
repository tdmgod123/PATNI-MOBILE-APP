-- Run after 009 as administrator. This authorizes full shop access for this email.
-- Existing primary owner, financial records, RLS and all inventory are preserved.
begin;
do $$begin
 if not exists(select 1 from public.owner_config where id=true and lower(email)='memonboy700@gmail.com') then
  raise exception 'Primary owner differs. Review owner_config before authorizing another email';
 end if;
end$$;
update public.owner_config
 set additional_owner_emails=array(select distinct lower(trim(x)) from unnest(additional_owner_emails||array['mobilepatni88@gmail.com']) as t(x))
 where id=true;
select email as primary_owner,additional_owner_emails from public.owner_config where id=true;
commit;
