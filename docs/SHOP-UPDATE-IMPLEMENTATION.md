# Shop simplification update — implementation and validation

Implemented against the existing React/Vite application; no replacement app, dependency changes or live data operations.

| Area | Files / database components |
| --- | --- |
| Dashboard, navigation, fresh stock forms and repeat mode | `src/main.jsx`, `src/styles.css` |
| Money Entry, linked settlement mapping and In/Out report | `src/MoneyEntry.jsx`, `src/money.js` |
| Storage selection and normalization | `src/storage.js`, `src/StockEditor.jsx`, `src/reports.js` |
| Stock funding, operational report filtering and exports | `src/engine.js`, `src/reports.js`, `src/exports.js`, `scripts/prepare-pwa.mjs` |
| Existing Edit/Delete, safe messages and offline queue | `src/EntryCorrection.jsx`, `src/ReportEntryActions.jsx`, `src/cloud.js`, `src/user-errors.js`, `src/outbox.js` |
| Database update | `supabase/migrations/011_money_entry.sql`; identical SQL Editor copy in `public/database-setup/011_money_entry.sql.txt` |
| Tests | `tests/money-entry.test.js`, `tests/money-fixture.mjs`, `tests/money-ui-browser.py`, `tests/pwa-browser.py`, `scripts/check-shop-ui.py`; existing `tests/database.test.js` storage grouping expectation updated to normalized display |

Migration 011 extends the existing private `_post` handler and audited amendment handler, adds `launch_control.money_entry_available`, and reuses events, journal, movements, obligations, handsets and stock-edit audit. It adds no business-data tables and deletes no historical records. Other receipts/payments post to a non-trading equity/clearing account, without sales revenue or operating expense. Owner-paid stock has a distinct funding journal label. Supplier debt and recoveries continue to use existing linked obligations.

Single-phone edits are unwound within the same database transaction before deleting unsold stock. Shared edits and linked sales/payments require a safe prior correction; unrelated stock is not changed. Reusing a cancelled IMEI remains prohibited by the existing uniqueness rule.

## Verified results — final review

- `npm ci --cache /workspace/.npm --no-audit --no-fund`: passed with the committed lockfile; `npm ls --depth=0` completed without missing/invalid dependencies. Existing dependency deprecation notices remain; no dependency upgrades were introduced.
- Complete Node suite: **92 passed, 0 failed, 0 skipped**, approximately 37 seconds.
- Final focused money/database verification run: **8 passed, 0 failed, 0 skipped**. This includes the newly added read-only deployment verification test and overlaps the full suite; do not add these counts together.
- Fixed a cross-day reporting defect: a payment edited on a later day now contributes only the net wallet adjustment on that correction day. Same-day corrections produce one corrected amount; date-cutoff filters retain the payment as it existed then. Cancelled mistakes disappear from normal current lists while immutable audit records remain.
- Four Chromium workflows passed through `python scripts/check-shop-ui.py`: local SQL-backed shop flow; intercepted email-code login/session flow; intercepted IMEI lookup/fallback/stale-response flow; and training scanning/report/export/restore/offline/mobile flow. No paid API calls or production data writes.
- The shop browser flow covers blank forms, Repeat Model, storage dropdown, used Pay Full, owner funding, Pending/Restock, full/partial sales, linked money entry, edit/delete persistence, stock editing/removal, date filtering, Excel download, print invocation and mobile width.
- `npm run build`: passed with Node 24.19.0 and Vite 7.3.7. Build-generated changes to the unrelated legacy reset SQL were restored and excluded from the delivery commit.
- Fixed a production offline-reload defect: same-origin pre-cached app assets now ignore the static server’s varying Origin header. API responses are still not cached. The previously failing offline test passed after this correction.
- Final production smoke (`tests/pwa-browser.py`) passed: anonymous login gate, no anonymous shop records, mobile layout, manifest/service worker/icons, offline PWA shell, no JavaScript errors.
- Frontend-source and built-output scans found no private-key blocks, secret-shaped Supabase keys or service-role JWTs. The existing production frontend uses a public publishable key. No `.env`, database dump or business backup is included in the deployable ZIP.
- `supabase/verify-money-entry.sql` was executed against the disposable database: migration 011 active, seven required tables have RLS, internal posting helpers remain private, owner RPC available only to signed-in callers. Running this script does not change records.
- `git diff --check`: passed; migration 011 and its SQL Editor copy are identical.

For browser reproduction, install Python Playwright and Chromium, then run `python scripts/check-shop-ui.py` after `npm ci`. The runner creates fresh local fixture/QA/training processes on available ports, uses a deliberately fictional public Supabase configuration, intercepts all remote API requests, and stops its processes afterwards. Set `CHROMIUM_PATH` if Chromium is not found automatically. Tests never use real owner credentials. The application has no configured standalone TypeScript-checking command; the production JS/JSX build and existing Edge Function compilation/adapter tests passed.

## Remaining deployment and validation boundaries

GitHub delivery is recorded in `FINAL-DEPLOYMENT-ROMAN-URDU.md`. No Netlify production deploy or live Supabase migration was performed during this review. The owner reports that backup and SQL update were already completed; remote database state and backup availability remain independently unverified. Migration 011 must follow 001–010 in staging and then be applied to the actual project before the new frontend is published. Existing old combined-update packages stop at 010 and must not be reapplied over 011. One-time owner startup for an uninitialized database remains required; historical opening balances are preserved, not silently replaced with zero.

Real email login/delivery, paid IMEI provider availability, physical USB scanner hardware, external scheduled backups and fresh production deployment were not exercised. API contracts and database behavior were tested with local fixtures; those results do not establish live service availability. Browser tests invoke the browser print action; physical printer output is not tested.

The Owner Funded checkbox means the entire stock purchase was paid personally. Mixed partial owner/shop funding requires a separate future workflow; do not simulate it with duplicate entries. Each Money Entry settlement links to one outstanding record; split a multi-invoice payment into explicit linked entries. Technical deletion is an audited cancellation, not a physical refund: actual returns/refunds remain distinct receipt/payment rows.

See **FINAL-DEPLOYMENT-ROMAN-URDU.md** for the exact remaining account actions. See **SHOP-UPDATE-ROMAN-URDU.md** for the complete staff guide and safe deployment checklist.
