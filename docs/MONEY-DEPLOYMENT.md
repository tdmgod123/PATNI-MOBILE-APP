# Existing-project release and Fresh Start

The owner's current instruction supersedes the earlier separate-staging proposal. Keep the existing Supabase project (`hugcsgdzcudtarncassh`), GitHub repository (`tdmgod123/PATNI-MOBILE-APP`), Netlify project (`patni-mobile`) and production URL. No new external project/database/site is required.

## Current live evidence and access boundary

The owner reported migration 011 marker true and 012 marker false. The full live schema, active wrapper, foreign keys, RLS, backup availability and readiness have not been independently verified. The workspace's outbound proxy rejects the Supabase host with `CONNECT tunnel failed, response 403`; no admin credentials or owner session are configured. Do not infer live readiness from local tests or a marker alone.

Run `supabase/inspect-existing-project.sql` in the existing project's SQL Editor. It is explicitly read-only and returns schema, table counts, foreign keys, policies, triggers, posting function fingerprints/readiness and recent backup-job status without customer values or credential values.

## Before the missing migration

Export the existing app's Backup & Restore → Export all data JSON privately. Verify it locally with:

`node scripts/verify-existing-backup.mjs PRIVATE-APP-BACKUP.json PRIVATE-RECEIPT.json`

The verifier replays existing events against current migrations in temporary in-memory PostgreSQL. It never connects to Supabase or creates a new external resource. It checks event identities/payloads and balanced journals and returns metrics to reconcile with the live report. This verifies the supplied backup only; it cannot prove that no newer live entries exist.

After backup verification, schema review and SEPARATE migration approval, apply only `supabase/migrations/012_outstanding_corrections.sql` if 001–011 are confirmed installed. Do not reapply the older combined installers merely because their URLs exist. Readiness flags alone do not replace schema checks. Recheck `supabase/verify-money-entry.sql` and historical counts/balances afterwards. No production SQL has been executed by this development task.

## Same-project preview

The existing Netlify PR preview uses `node scripts/build-preview.mjs` and the SAME ordinary `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` public configuration used by this app. No PATNI_PREVIEW_SUPABASE_* staging settings are needed.

`PATNI_PREVIEW_MODE` defaults to `READ_ONLY`. The app can authenticate the existing owner and read snapshot/reports; UI transaction writes, setup/settings/restore RPCs and IMEI provider calls are blocked. This is a client-side guard against accidental UI writes, not a replacement for Supabase owner authentication/RLS. A signed-in owner still has their normal database privileges outside this guarded app.

Only after verified backup, schema/migration checks and owner approval for test writes may an administrator set `PATNI_PREVIEW_MODE=APPROVED_TESTING` for the Deploy Preview context and rebuild. Complete workflows then use this same database and become real saved transactions until the separately approved reset. Pause normal business entries during that test window and label fictional records clearly. This configuration does not authorise reset, merge or production deployment. Production builds are unaffected by the preview mode.

## Separate, guarded Fresh Start

Install `supabase/maintenance/clean_start_helpers.sql` only after schema/backup review and approval for this non-destructive helper installation. Public maintenance URLs now install the guarded helpers only; they contain no executable reset call and no historic pre-filled approval. The legacy reset function is disabled by the new installer. Previously downloaded/production copies stay unchanged until this release is approved, so do not run old reset files.

The commented reference `supabase/maintenance/fresh-start-workflow.sql` describes distinct steps:

1. Prepare a new UUID plan: archive all known business rows, preserved settings/integration metadata and a replayable backup in the private existing `patni_admin.clean_start_backups` table. Business rows do not change.
2. Download `export_fresh_start_backup(PLAN_ID)` as a private JSON file outside the repository.
3. Run `node scripts/verify-fresh-start-backup.mjs PRIVATE-ARCHIVE.json PRIVATE-RECEIPT.json`. It verifies canonical SHA-256, exact business-row restoration and foreign-key integrity in temporary memory.
4. Record the exact verification receipt with `verify_fresh_start_backup`. It is an administrator acknowledgement of the independently run verification, not a remote attestation service.
5. Show the owner the actual plan ID, checksum, deleted-table counts, verification outcome and preserved items. STOP for separate final confirmation.
6. Only after that approval call `execute_fresh_start` with the exact confirmation phrase. A stale backup, changed ledger, missing verification or unknown public table, external incoming foreign key or unreviewed business trigger blocks it. The entire clear/zero-opening/epoch change is one transaction; failures leave the private prepared backup and original rows intact.
7. Verify zero totals and reconnect every device. Old drafts and Repeat Model cache clear; old outbox requests are retired locally and cannot post into the new epoch.

No user-table schema, RLS, auth user, owner configuration, integration, TAC mapping, lookup quota/history or backup-job log is removed. Supplier/customer names live in handset/obligation/event rows in this repository; those active business references clear. Unknown live supplier/customer tables stop reset until reviewed, rather than silently leaving old balances or erasing unrelated data.

## Same-project recovery

`restore_fresh_start` has a separate approval phrase and restores the archived business rows into the SAME database. It works only while the post-reset book is unchanged. New entries, a changed epoch or a bad checksum block it. It preserves event IDs, payment allocations, audit links and row values, keeps identity sequences monotonic and rotates the ledger epoch again to invalidate stale device requests. The archive remains private after restore. If genuine new entries exist, stop for administrator reconciliation; do not delete them to bypass the restore gate.

## Validation and deployment boundary

`npm test` covers accounting, migration, RPC, reset/restore, rollback, idempotency and permissions in temporary memory. `npm run test:browser:money` covers the existing money workflows plus reset-epoch/cache retirement and read-only preview guards using localhost/intercepted APIs. `npm run build` packages the existing app and install-only maintenance downloads; it executes no live SQL.

Do not merge or deploy production before actual database checks and explicit release approval. Approve migration, test writes, final reset, restore (if needed) and production release separately. Keep a private pre-migration backup and a second verified post-testing/pre-reset archive.
