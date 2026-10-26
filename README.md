# PATNI MOBILE ZONE

Current release: [same-project Fresh Start guide](public/SAME-PROJECT-FRESH-START-ROMAN-URDU.md) and [deployment checklist](docs/MONEY-DEPLOYMENT.md). Use the existing Supabase/Netlify projects. Fresh Start is prepared only, requires a verified private backup and separate final owner approval, and is never run by the build.

Chromebook-first retail inventory and accounting PWA, with a React frontend and transactional Supabase PostgreSQL backend.

**Current access:** the existing public site uses the supplied Supabase project connection. Email-code login is now the default, with Google optional. Apply migration 003 and configure the email templates in [EMAIL-LOGIN.md](public/EMAIL-LOGIN.md). The verified owner can start shop setup without the former ten-item technical checklist; RLS, opening confirmation and accounting validation remain enforced. No unverified service has been marked passed.

**Verification:** 85 passing automated tests cover database/accounting behavior, owner access and startup health checks. Browser fixtures cover email-code errors/success, session persistence, recovery and mobile layout. Actual email delivery, real owner login on two devices, IMEI API access and scheduled backups remain unverified. The publishable key cannot administer the database or SMTP settings.

Opening save error `UPDATE requires a WHERE clause`: apply only [migration 004](supabase/migrations/004_safe_updates.sql), then retry the existing pending request. See [recovery steps](public/OPENING-REPAIR.md).

Lookup failed with “Failed to send a request to the Edge Function”: the latest live check returned 404 for the undeployed `tac-lookup` backend. Use [IMEI-SETUP.md](public/IMEI-SETUP.md) to deploy the complete single-file function. A provider-issued key is still required for unknown TACs; manual entry and Repeat Model remain available.

## Run

Requires Node.js 22.12+ (tested with Node 24).

```sh
npm ci
npm run dev
npm test
npm run build
```

Without valid public Supabase frontend configuration, the production build displays only a setup-required screen. It never seeds data. Fictional fixtures are available only with `npm run dev:training` or the separately generated `training-dist` build; never publish a training build at the business URL.

For real operation, follow [SETUP.md](public/SETUP.md). The app confirms a real transaction only after `post_event` returns from PostgreSQL. IndexedDB stores an unfinished form or an unconfirmed retry request; it is not the business ledger. Authentication sessions are maintained by the Supabase SDK.

## Project

- `src/main.jsx`: dashboard, eight actions, reports, scanning, recovery, closing, settings.
- `src/engine.js`: deterministic sample engine, exact-cent summation, dates, metrics.
- `src/reports.js`: transaction-based reports and status at a business-date cutoff.
- `src/exports.js`: real ExcelJS XLSX and jsPDF exports, including combined daily worksheet.
- `supabase/migrations/001_core.sql`: schema, owner checks, RLS, atomic posting, restore, closing.
- `supabase/migrations/002_production_launch.sql`: original commissioning controls, atomic opening balances, provenance, recovery audits and integration status.
- `supabase/migrations/003_owner_access.sql`: verified email/Google owner access, private audited owner startup and health checks.
- `supabase/migrations/004_safe_updates.sql`: explicit singleton predicates for opening saves, settings, legacy activation and restore; compatible with safe-update protection.
- `src/OwnerLogin.jsx`: email-code login, resend cooldown, clear errors and optional Google login.
- `supabase/functions/tac-lookup/index.ts`: verified-owner HiCellTek/IMEI.info adapter, canonical CORS headers, TAC cache and truthful configuration status.
- `scripts/package-imei-function.mjs`: generates a self-contained Dashboard editor copy under `public/function-setup/`; no keys are embedded.
- `scripts/backup.mjs`, `scripts/close.mjs`: unattended operations.
- `tests/database.test.js`: real PostgreSQL engine tests using PGlite, plus reports and export verification.
- `tests/browser.py`: Chrome workflow smoke checks.
- `docs/ARCHITECTURE.md`: transaction contracts and accounting.
- `docs/ACCEPTANCE.md`: completed checks and production verification checklist.
- `artifacts/`: generated sample reports and test results.

## Everyday operation

1. **Stock In** or **Used Stock In**: enter one handset once. This also creates the purchase register entry. Add payment only when money actually moves.
2. **Repeat Model**: model stays locked; price/storage are editable. Scan a Luhn-valid 15-digit IMEI followed by Enter or Tab. Wait for the success message. A busy or disconnected scan is explicitly rejected and must be retried.
3. **Sale**: scan existing IMEI, enter sale value, add received payments, and confirm. Unpaid value requires a customer and creates a receivable.
4. **Pending**: hand over to a shopkeeper. Pending Report provides Sold and Restock actions.
5. **Balance Report**: click Receive / pay to settle an existing obligation. This never repeats the sale, expense, or purchase.
6. **Cashbook**: recoverable advances, loans, opening capital, and account transfers. Record operating expenses in Expense.
7. **Reports**: select a business date, month or range; download Excel or PDF. The Daily Report scrolls across six sections, with cashbook and reconciliation below.
8. For a mistake, open a record's history and use a reasoned reversal. Enter the corrected transaction afterward.

No spreadsheet or screen recording was attached to this task. The Daily Report follows the specified six-section structure; exact visual matching to an unavailable reference has not been verified.

## Limits that matter

- Production needs HTTPS, Supabase configuration and a real verified owner. Real email delivery and cloud business operations must still be tested; training fixtures are isolated from production.
- Initial online owner sign-in is required per device. Supported new entries can use the durable device outbox; only server-confirmed entries affect reports. See public/OFFLINE-AND-SECOND-EMAIL.md. No uncertain request is silently discarded or retried with a different ID.
- The default 12:00–01:00 business session is fixed in the server functions. Changing it requires a reviewed migration, not a cosmetic setting.
- Account deficits are allowed, displayed in red, and need reconciliation. Cash counts do not silently change ledger balances. Differences require an explicit explained accounting correction.
- Manual returns reverse the whole original event and its original payment accounts. This is a full cancellation/return flow, not arbitrary partial refunds or stock write-downs.
- Every IMEI remains unique forever, including reversed stock. Reacquisition of a previously supplier-returned handset needs a future explicit reacquisition workflow; it must not be added as a second handset.
- Purchase Report also supports quantity-based chargers/covers/cables and other resale acquisitions, with linked payments and supplier debt. These remain resale inventory assets, not operating expenses. Accessory sales/returns beyond reversing an acquisition require a separate future workflow. Card payments use Other with identifying notes.
- TAC lookup may cost money and may not identify every model. It never fills storage or color. Known mappings and Repeat Model keep working without the provider. See the provider configuration guide.
- Email reminders are not enabled. Due/overdue reminders are available in Balance Report.
- Snapshot-based client reporting is tested at 500+ handset records. For multi-year large ledgers, move heavy reports/exports to server-side pagination without changing transaction contracts.
- JSON backups rebuild business transactions/closings; provision authentication, owner configuration and secrets separately. Use managed/native PostgreSQL backups as a second recovery layer.

## Updating

Keep the lockfile and source under version control. Back up before applying migrations. Never modify an already applied migration in production; add a new migration after the currently installed 008 for future changes. Test against a separate Supabase staging project, run the acceptance checklist, then deploy a new static build. Schema changes must retain the version-1 event payload reader or provide a tested versioned migration/restore path. A schema-only SQL dump plus full database dump is recommended before upgrading.

## Final owner-requested update

Compact desktop forms and explicit mobile steps, per-piece stock edits, audited report Edit/Remove, wallet balance corrections and the reporting map are included. See [FINAL-UPDATE.md](public/FINAL-UPDATE.md) and [hisab_kitab.txt](public/hisab_kitab.txt). Apply migration 008 or the current combined update to enable financial corrections. The owner authorized a full reset after backup, but the live reset has NOT been executed by this workspace. Use the reviewed administrator-only final-fresh-start SQL, which archives the ledger and resets all real/test entries exactly once.

## Slow internet and additional email update

Read [OFFLINE-AND-SECOND-EMAIL.md](public/OFFLINE-AND-SECOND-EMAIL.md). Migration 009 adds explicit additional owner emails; `supabase/add-secondary-owner.sql` authorizes the requested address after 009. Existing records and primary owner are preserved. Owner-scoped IndexedDB caches confirmed snapshots and a FIFO outbox; the cloud remains authoritative. Provider TAC caching policy has not been changed or activated by this update.

## Available used stock and prepaid suppliers

Used Stock Report defaults to available-only model folders; acquisition history remains a separate tab. Cashbook quantity is not an inventory grand total. Migration 010 links paid supplier advances to handset receipts, supports partial coverage, audited reversal and backup replay, and preserves all existing records. Read [CLOSING-STOCK-ADVANCES.md](public/CLOSING-STOCK-ADVANCES.md). The current complete non-destructive update includes 006–012; do not reapply older standalone wrappers afterward. IMEICheck still needs its exact provider contract and live verification.
