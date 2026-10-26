# Release: outstanding management and accounting corrections

Existing React/Vite/Supabase architecture retained; no new dependency or table.

## Database approval boundary

Do not run migrations on production until the owner separately approves. Export the existing private business backup and verify its timestamp, accessibility and restoration in an isolated project first. Backup availability has NOT been verified for the real project.

Existing installations through 011: apply `supabase/migrations/012_outstanding_corrections.sql` after approval. Older installations on 001–005 can use the generated `public/database-setup/complete-business-update.sql.txt` (006–012). Installations on 001–003 can use the generated `stock-advance-update.sql.txt` (004–012). Run the complete transaction, not selected fragments. No reset, seed or fresh-start script is required.

Run `supabase/verify-money-entry.sql` before/after and retain results privately. It verifies RPC/helper availability, the active 012 wrapper, RLS and helper grants. Existing records are retained. The migration has isolated PostgreSQL tests, repeated-install tests and backup replay coverage. This does not verify actual production schema drift, production RLS observations or external backup delivery.

Migration 012 adds one readiness flag, private helpers and the existing posting-wrapper extension. Multi-record payments remain one event with allocations in JSON, using existing obligations/movements/journal. Corrected debts resolve through audited correction chains. IMEI corrections retain pre-correction reference payloads in an owner-visible audit event. Sold cost corrections restate COGS on the sale date. Historical closed days require reopening with audit reason.

## Netlify

Repository: tdmgod123/PATNI-MOBILE-APP. Production branch remains main. Build `npm run build`; publish `dist`; Node 24; SPA fallback already configured. Existing source-controlled `.env.production` contains public frontend settings; no backend service key may enter VITE variables.

Deploy Preview uses `node scripts/build-preview.mjs`, which overrides the two frontend Supabase variables from separate `PATNI_PREVIEW_SUPABASE_URL` and `PATNI_PREVIEW_SUPABASE_ANON_KEY` settings. Netlify site administrators must configure those public staging settings for a SEPARATE project in the Deploy Preview scope. Missing values produce setup-required; the wrapper rejects the tracked production URL. Production `VITE_` settings are never inherited as a preview fallback. Install migrations in that isolated project and configure owner authentication/redirect URLs there. Never put a service-role, SMTP, lookup-provider or Drive secret in VITE variables.

Without staging configuration the preview shows setup-required. This is deliberate; it does not demonstrate a failed build or an old interface. To diagnose an actually stale preview compare its commit SHA and asset filenames with the PR head, Netlify build logs, publish directory and service-worker cache. Do not enter test transactions against production to check freshness.

Production hosting connection, deploy-preview URL and remote environment configuration require Netlify account access and remain externally verified only when actual status evidence is available. Local production builds and local browser fixtures do not prove successful Netlify deployment or live Supabase connectivity.

## Validation

`npm test`: isolated unit/accounting/PostgreSQL/RPC/regression tests.

`npm run test:browser:money`: two Playwright suites, each with a fresh local PostgreSQL fixture; includes stock scanning, Repeat Model, five storage options, supplier selection, partial payments, recovery, edit/delete, Excel/printing, refresh and desktop/mobile layout. Requires Python Playwright and Chromium. Use CHROMIUM_PATH to select another Chromium binary. No remote database is used.

`npm run build`: generates the production app and current non-destructive update downloads. The build does not execute database SQL or deploy anything. Older maintenance SQL files remain separate legacy maintenance assets and are NOT release instructions.

GitHub validation workflow runs unit/database tests, build and both isolated browser suites on PRs and codex branches. Its real remote result must be checked independently after pushing.

## Final approval sequence

1. Review PR and actual CI results; do not merge yet.
2. Confirm verified production backup, inspect live schema read-only and approve migration separately.
3. Apply approved non-destructive SQL with owner present; validate counts/RLS/readiness and reconcile real balances.
4. Verify a separate staging Deploy Preview, including exact PR head.
5. Obtain final approval to merge main and publish production.
6. Reconcile production read-only; real staff transactions resume only after verification.
