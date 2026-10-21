# PATNI MOBILE ZONE — clean start after testing

This operation resets ALL existing business entries, opening money, phones and debts to zero. The owner has requested this because these entries were testing. Do not use it after starting genuine trading.

1. In the app, open **Backup & Restore → Export all data**. Keep that JSON in a safe place outside the Chromebook.
2. Close all PATNI app tabs/windows on every phone and computer until the reset finishes. This avoids transactions already in flight.
3. Open your [Supabase SQL Editor](https://supabase.com/dashboard/project/hugcsgdzcudtarncassh/sql/new), select the project administrator (`postgres`) and a **New query**.
4. Open [the complete clean-start SQL](/maintenance/clean-start.sql.txt). Copy its ENTIRE contents into the editor and Run. Do not select only some statements. It includes the safe-update repair and required database update; you do not need to find or combine migration filenames.
5. The first run must show `business_transactions`, `handsets`, `balances`, `money_movements`, `journal_rows`, `accessory_purchases`, and `daily_closings` as **0**; `private_backups` as **1**; `shop_entry_enabled` as **true**. If there is any SQL error, stop: nothing from that transaction should be committed. Keep the error text for diagnosis.
6. Reopen/refresh PATNI MOBILE ZONE on each device. Sign in with the same owner email if asked. Check **Cloud confirmed**, the zero dashboard, empty reports and zero money-account balances. A new zero opening setup is already recorded; do not enter test opening phones again.
7. Use **STOCK IN** for your first real box-pack handset, or **USED STOCK IN** for a used handset. Scan the actual IMEI; confirm brand/model, storage and cost. Purchase cost alone does not create Cash Out: enter only payments actually made. Until a real IMEI provider is configured, enter brand/model manually and use Repeat Model for the next phones.

## What remains unchanged

The owner account and email-code login, RLS, schema, business settings, TAC mappings, actual lookup-usage history, integration status and API secrets are preserved. A new administrator audit entry records this reset. No service check is falsely marked passed. This reset is not a production-readiness certification and does not activate an IMEI provider or scheduled off-site backups.

A private pre-reset archive is saved in `patni_admin.clean_start_backups` within the same database before deletion. It is inaccessible to app/browser roles. Keep `patni_admin` OUT of the Supabase Data API exposed schemas. This same-database archive supplements your downloaded backup; it is not protection against losing the whole database project.

This particular SQL file has a fixed reset request ID. If you accidentally run **the same file** again, it preserves subsequently added real records and reports `already_completed: true` in the reset receipt. Do not change the request UUID or remove the archive to force another reset. A rerun's current counts can contain your new real stock and should not be forced back to zero.

## Inspect or recover the old testing records

In SQL Editor only, run:

```sql
select created_at, row_counts, backup->'business_backup' as business_backup
from patni_admin.clean_start_backups
where id = '165b31d0-fff9-422d-bc28-743e7fe6e7ed'::uuid;
```

The archive contains a replayable `business_backup` and raw table copies under `backup.tables`. To inspect a restore, use a separate, empty Supabase project with the same schema. Restore your downloaded PATNI JSON (or the exact `business_backup` JSON value), reconcile counts and balances, and keep it separate from new real trading. The regular restore refuses to overwrite records or the confirmed zero opening. Never delete the real book to inspect old test entries.

The developer has not run this reset on your cloud database: administrator database access is not available through the supplied public key. Successful completion in your SQL Editor and a fresh cloud snapshot are the confirmation that the real database is clean.
