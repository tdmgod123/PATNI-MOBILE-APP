-- Non-destructive support for a controlled clean start.
-- Applying this migration alone does NOT reset records or change balances.
begin;
alter table public.launch_control add column if not exists ledger_epoch uuid;
create or replace function public.post_event(p jsonb,request_id uuid) returns uuid language plpgsql security definer set search_path=public as $$declare c launch_control%rowtype;begin
 perform require_owner();perform pg_advisory_xact_lock(739241);select * into strict c from launch_control;
 if c.ledger_epoch is not null and (p->>'ledger_epoch') is distinct from c.ledger_epoch::text then raise exception 'The shop was reset. Reload the app and start a new entry; do not retry an old test request';end if;
 if c.environment='PRODUCTION' and (not c.trading_enabled or not c.opening_complete) then raise exception 'Trading is locked until live checks and opening balances are completed';end if;
 if p->>'kind' like 'opening_%' then raise exception 'Use the dedicated opening-balance setup';end if;
 if p ? 'entry_origin' then raise exception 'Entry provenance is assigned by the server';end if; return _post(p,request_id,now(),false);end$$;
-- CREATE OR REPLACE preserves existing owner-only RPC grants and checks.
commit;
