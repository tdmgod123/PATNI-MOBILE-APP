> Lookup transport error: see [IMEI-SETUP.md](/IMEI-SETUP.md) and the [single-file Dashboard code](/function-setup/). The latest live check found the function missing (404); source code alone does not deploy it.

> Current owner access: use [EMAIL-LOGIN.md](/EMAIL-LOGIN.md). After the existing 001/002 schema, apply 003_owner_access.sql and update the email-code templates. Google OAuth is optional. The current hosting URL is public; no ChatGPT hosting login is required. The legacy commissioning checklist below is superseded by the owner startup in migration 003.

# Current production launch

The production build no longer offers sample records. Start with [GO-LIVE.md](GO-LIVE.md). Apply migrations **001 then 002**, run the private owner registration SQL, and complete real-service checks before enabling trading. Training is a separate build only.

# PATNI MOBILE ZONE — owner and deployment guide

This project does not create a Google or Supabase account automatically. The sample workspace is temporary practice data. Complete the steps below before recording real stock.

## 1. Supabase PostgreSQL

1. Create a Supabase project in an appropriate region. Keep its database password in a password manager.
2. Open SQL Editor and execute `001_core.sql`, `002_production_launch.sql` and `003_owner_access.sql` and `004_safe_updates.sql` from `supabase/migrations`, in that order, then register the owner with `supabase/owner-setup.sql`. Run the schema migrations once in a fresh project. Alternatively use Supabase CLI migrations (`supabase link`, then `supabase db push`).
3. Set the owner's exact Google email using an administrator connection:

```sql
update public.owner_config
set email = 'YOUR_ACTUAL_GOOGLE_EMAIL'
where id = true;
```

The placeholder email intentionally authorizes nobody. Do not disable RLS or expose the service-role key to solve a sign-in problem.

4. In Project Settings → API, obtain the project URL and legacy anon key (or the client key supported by your installed Supabase SDK). The frontend requires only public client credentials.
5. In a local `.env`, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` using `.env.example`. Never set a service-role key in a `VITE_` variable.

## 2. Google sign-in

1. Create/select a Google Cloud project. In Google Auth Platform configure branding, audience, and the OAuth consent screen. Add the owner as a test user while the OAuth application is in testing.
2. Create an OAuth client of type Web application. Copy the exact callback URL displayed by Supabase's Google provider configuration into Google's authorized redirect URIs; it normally ends in `/auth/v1/callback` on your project domain.
3. Paste Google's client ID and secret into Supabase Authentication → Providers → Google, and enable the provider.
4. In Supabase Authentication → URL Configuration, set the production Site URL and allow your exact deployed application origin as a redirect URL. Add localhost only for development.
5. Build/deploy the app, click Continue with Google, and sign in as the configured owner. The server checks confirmed email, Google provider, and the configured identity on every privileged call.
6. After the first successful sign-in, optionally pin `owner_config.owner_id` to that user's UUID from Supabase Authentication → Users. Pinning adds an ID check as well as the email check.
7. Try another Google account. It must not retrieve a snapshot, write a transaction, or read protected tables.

The existing Sites URL is public. Only the application’s verified owner login is required for private business records.

## 3. Build and publish

Requires Node.js 22.12+.

```sh
npm ci
npm test
npm run build
```

Deploy the entire `dist/` directory to an HTTPS static host. For example, use a static host's Git integration with build command `npm run build` and output `dist`, supplying the two VITE variables in its build environment. All browser writes and reads go directly to protected Supabase RPCs; no frontend host database is needed.

The included Sites manifest preserves the private project identity for Sites publication. Other static hosts can use the same build. Never place `.env`, database dumps or backups in `public/` or `dist/`.

Verify `/manifest.webmanifest`, `/sw.js`, icon files, and built assets are served with correct MIME types. The service worker caches only app-shell resources. Auth, Supabase and business data are never placed in the app-shell cache. An offline shell does not imply offline transactions.

## 4. Chromebook and scanner

1. Open the HTTPS app URL in Chrome and sign in.
2. Use Chrome's address-bar install icon, or menu → Cast, save and share → Install page as app / Create shortcut. Chrome labels vary by version. You can also use Settings → Install on Chromebook.
3. Connect the USB scanner (use a compatible adapter if needed). Configure it as USB HID keyboard and set suffix to Enter or Tab. Avoid a prefix or carriage-return-plus-tab combination that sends two terminators.
4. Open Stock In, select New Model or enter manual brand/model, storage and cost. Click the IMEI input.
5. For practice only, use dummy IMEI `356789010000014` if it passes the visible validator; the guaranteed-valid fixture can be generated with `makeIMEI(1)` from `src/engine.js`. Never label a real phone with a dummy identifier.
6. Save and verify the success message. In Supabase Table Editor verify a handset row, one stock event, purchase history, and no payment if no payment was entered.
7. Switch to Repeat Model and scan additional unique IMEIs. Wait for each confirmation. Keep the field focused. Storage and price can change without changing the locked model.
8. A duplicate, busy scanner, lost connection or failed database request must show an error. Retry an unconfirmed request with its original ID using the recovery bar. Do not type the transaction again.

## 5. Server-side IMEI/TAC lookup

The adapter follows IMEI.info's documented service-0 synchronous endpoint and official client field mapping:

- Documentation: https://www.imei.info/api/imei/docs/
- Official client: https://github.com/imei-info/imei-check-api-node

Confirm provider access, supported devices, terms, credits and current pricing with the provider. This project does not include a subscription, guarantee a model match, or make a live paid check during tests.

Deploy with Supabase CLI:

```sh
supabase functions deploy tac-lookup
```

Set the following through Supabase's secret manager (do not commit real values): `APP_ORIGIN` (exact app origin), `IMEI_PROVIDER=imei.info`, `IMEI_API_KEY`, `IMEI_DAILY_LIMIT` (for example 20). Supabase supplies the function's URL and service credentials in its runtime; verify their availability.

The function verifies the authorized owner token, validates IMEI, extracts the first eight digits as TAC, reads the database cache, reserves a rate-limited attempt, and calls the provider only for unknown TACs. The configured daily cap counts attempts including failures, using UTC boundaries. A 15-second timeout falls back to manual entry. Pending provider results are not represented as identified models. Unknown brand/model fields are not guessed or cached. The provider may receive the full IMEI. Do not log provider request URLs because this provider requires a key in its query string.

Storage and color remain owner-entered. Different TACs for the same model are saved independently. Repeat Model bypasses this function entirely.

## 6. Automated closing

Run `npm run close` on a trusted server with `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` configured as server secrets. Schedule it daily after 01:00 Pakistan time, for example 20:05 UTC. `scheduled_close()` catches up all eligible unclosed days and uses a primary key to avoid duplicate closings.

The frontend also displays unclosed dates on launch and lets the owner open and review each Daily Report. A scheduled closing never invents an actual physical count. To enter a later count/correction, reopen the day with a reason and close it again. Reopening remains in `closing_audit`.

The next day's opening cash is the cumulative confirmed wallet ledger balance. A physical discrepancy does not overwrite it. Record a separately explained correction/capital movement when appropriate and review the difference with your accountant.

Closed-period entries (01:00–11:59:59) require an explicit business-date confirmation. 00:59 belongs to the previous business date; 01:00 starts the closed period. All reports use Asia/Karachi business dates.

## 7. Google Drive off-site backups

Google sign-in does not itself grant Google Drive backup access.

1. Enable Google Drive API in a Google Cloud project.
2. Create a dedicated OAuth web/desktop client for the trusted backup job and complete an offline-consent authorization for the owner. Request a Drive scope that can create files in the chosen folder. Prefer `drive.file`; create the backup folder using that same app or grant access through Google Picker. Avoid broad access if not required.
3. Store the refresh token, client ID, client secret, and folder ID in the scheduler's secret manager. Testing-mode Google OAuth refresh tokens may expire; configure the consent application appropriately and monitor failures.
4. Create an app-accessible folder named `PATNI MOBILE ZONE / BACKUPS`. Set `GOOGLE_DRIVE_FOLDER_ID` to the BACKUPS folder's ID.
5. Configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_DRIVE_FOLDER_ID`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` for the server job. Do not expose them to the frontend.
6. Run `npm run backup`. The job obtains a consistent versioned transaction snapshot, writes a restricted-permission local backup, uploads a uniquely dated file, checks its size/checksum metadata, and records success in `backup_runs`. It exits unsuccessfully on a failed upload.
7. Schedule daily at 20:15 UTC. An example GitHub Actions workflow is included. Configure job failure alerts; the application does not claim email delivery is enabled.
8. Inspect `backup_runs`, locate the actual file in Drive, download it, and test restoration to a separate empty project before trusting the schedule. Keep multiple generations and encrypted offline copies. Set retention according to your business requirements.

The JSON contains private customer/business information but no authentication secrets. Local JSON files are not encrypted by this script; use encrypted server storage and encrypt offline copies. Supabase managed backups/PITR depend on plan and are separate from this application export. Verify the actual plan's backup availability and keep an off-site PostgreSQL `pg_dump` as a second layer for full schema/configuration recovery.

## 8. Manual backup and safe restoration

1. Backup & Restore → Export all data downloads an ordered version-1 JSON file from a confirmed cloud snapshot.
2. For a restoration drill, create a fresh Supabase project, apply the migration, authorize the same verified owner, and point a separate staging app at it.
3. Sign in to that empty application, choose the JSON backup, and click Validate & restore.
4. The server locks the ledger and requires zero existing events. It validates/replays all source events within one transaction. A malformed event rolls back the entire restoration. Existing newer records cannot be overwritten.
5. Compare event count, unique IMEIs, owned inventory value, cash/bank wallets, receivables, payables, monthly P&L, and selected daily reports with the source backup. Reconfigure secrets, Google OAuth URLs, cron, and Drive delivery separately.
6. Only after reconciliation should the production application point at the recovered database. Keep the old database intact until recovery is confirmed.

For very large backups or full disaster recovery, use PostgreSQL native backups into an isolated project with an administrator. Never run destructive restore commands against a live trading database.

## 9. Mandatory live acceptance before trading

- Verify authorized login and rejection of a different Google account.
- Add a test handset; refresh, close/reopen Chrome and inspect its database row.
- Sign in on a second device and verify that same row and totals.
- Simulate disconnect before saving and after sending a request. No offline request may be marked saved. Retry uses the same ID; only one event/payment may exist.
- Simultaneously attempt to sell one test IMEI from two devices. Exactly one sale must commit.
- Inspect real Excel and PDF downloads, with at least 500 phones.
- Run the scheduled job and confirm an actual dated file in Drive.
- Restore that file to an empty staging project and reconcile all totals.
- Use a physical USB scanner for Enter and Tab, including rapid scans and duplicate/error recovery.

The included automated suite uses a real local PostgreSQL engine (PGlite) with stubbed Supabase auth. It proves SQL posting invariants; it does not substitute for these real cloud, browser-session, provider, hardware and scheduler checks.
