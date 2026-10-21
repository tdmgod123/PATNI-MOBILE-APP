# Lookup connection diagnosis and deployment handover

Real OPTIONS and status POST requests to the configured project's `tac-lookup` endpoint returned HTTP 404 / NOT_FOUND / Requested function was not found. The proprietor confirmed no provider key has been obtained. No live provider lookup is active or verified. This is not evidence of an unsupported IMEI.

The existing function is now packaged as a self-contained Dashboard editor file with pinned SDK imports, SDK-maintained CORS request headers, the canonical app origin by default and verified email/Google owner enforcement. A status check reports credential presence without implying verification or making an external API request. Database status errors no longer invent zero usage. Browser errors distinguish 404, owner denial and transport/CORS problems. A late response for an earlier IMEI is not applied to a different currently scanned handset.

Intercepted browser checks also pass for clear 404 errors, truthful no-key status, manual fields remaining editable, stale-IMEI response rejection and 390px Settings layout.

48 automated tests pass, including actual handler execution with injected test clients/provider responses, preflight, anonymous/foreign-origin denial, no-key fallback and cached-TAC behavior. No real API key or provider response has been tested. Function deployment and Edge Function secrets require the project administrator; the available publishable key cannot perform them. See `/IMEI-SETUP.md`.

# Opening save repair — migration 004

A real owner screenshot reported `UPDATE requires a WHERE clause` while confirming opening balances. The supplied `post_opening_batch` had an unfiltered final update of the singleton launch-control row. The same pattern existed in settings, legacy activation and restore. Migration 004 adds explicit `WHERE id=true` predicates to all four existing functions, preserving grants, security, data and financial checks. Historical migrations 001–003 are unchanged.

42 local tests pass. New tests check all four predicates and unchanged function grants, simulate the observed late failure to prove atomic rollback, retry the identical pending request UUID, verify one opening set with no new sales/cash receipts/expenses, preserve existing records on reapplication, and restore opening provenance into an empty test database. PGlite does not include Supabase’s safeupdate extension; the extension itself was not run locally. No live customer records were accessed or changed. The administrator must apply 004 in SQL Editor, then retry the pending opening request on its original device.

# Owner login and startup update — live verification outstanding

The proprietor explicitly requested removal of unnecessary approval barriers and approved email-code login after Google returned `invalid_client` / invalid Client Secret. The new migration 003 permits only the configured, confirmed email or Google owner, preserving any pinned owner UUID. The working dashboard replaces the ten-item technical checklist with an explicit, audited owner startup action. It does not mark untested services as verified.

Apply migration 003 in Supabase SQL Editor and update Magic Link / Confirm signup templates to include `{{ .Token }}`. These are administrator operations unavailable through the publishable key. No business records, RLS policies, IMEI uniqueness, atomic accounting, opening-balance requirements or restore protections are removed. Google remains optional. Live email delivery, actual owner-session persistence across real devices, API lookup and backups are still unverified. Built-in Supabase mail limits/team restrictions may require custom SMTP.

The owner startup RPC is authenticated-only, checks owner identity, journal balance and RLS before enabling opening setup, and is idempotently audited. Opening balances still require explicit confirmation. Another authenticated email, an unconfirmed email and anonymous callers remain denied. Backend service status remains truthful in Settings.

Current checks: 39 automated tests pass, including verified email owner access, denial of other/unconfirmed accounts, private and idempotent startup, opening-accounting safeguards and health failures. Intercepted browser checks pass for email rate limits/invalid codes, confirmed session loading, reload persistence, owner startup, unknown-commit recovery and mobile layout. No real email was sent by these tests. Latest live auth settings: Google enabled, Email enabled, email autoconfirm disabled. The previously supplied Google error explicitly rejected its Client Secret; email-code login avoids that dependency.

The older technical commissioning record below is retained as history; its mandatory checklist policy is superseded by the owner’s request and migration 003.

---

# Production launch status — NO GO

## What was inspected

- Existing application: https://patni-mobile-zone.digiguider.chatgpt.site/
- Site audience: public shell; business data remains protected by application/database authentication.
- Hosting environment revision at inspection: 0, with no configured keys.
- Managed execution environment: no database/provider/OAuth secrets or outbound identities configured.
- Existing scheduled jobs: none.
- Source of previous figures: disposable browser-generated sample fixtures. No authoritative cloud database was connected by this application.
- No database delete, truncate, reset, or data overwrite was performed. There were no connected production records to classify or clean. An unrelated external database must be inspected separately before any future cleanup.

The source, built sample, fictional fixtures and Git history were backed up before modification in `/workspace/patni-launch-backup/`. This is a project/build backup, not a claim that unsubmitted browser forms or an unknown external database were recovered.

## Implemented in the existing application

- Production missing-configuration screen; no automatic sample ledger and no sample-mode entry point.
- Explicit separate `training` build for fictional tests. No training IMEI/TAC or party fixture appears in production bundles.
- Public-key validation and build protection against accidentally exposing backend secrets.
- Google sign-in integration with backend owner authorization. The exact proprietor-supplied Gmail is in the administrator-only `supabase/owner-setup.sql`; it has not yet been applied by a project administrator.
- Dashboard is hidden until an owner-authorized cloud snapshot succeeds. A locally present session alone does not reveal data.
- Migration 002 adds a server-enforced launch lock. Browser users cannot mark checks passed or enable trading.
- Atomic one-time opening Cash/Bank/other wallets, box-pack/used IMEIs, supplier payables and customer receivables. Opening values do not create new purchase/sales/expense totals or new Cash In. Duplicate/invalid records roll back the complete batch.
- Opening retries retain the same payload and UUID, including after an ambiguous/lost response. Existing ledger data cannot be overwritten by the setup wizard.
- Backup/restore preserves opening provenance and audits; restore locks production for verification.
- HiCellTek documented TAC adapter, server-only key, database cache, reserved attempts, model mismatch rejection, manual fallback and real success/remaining-usage status. The original IMEI.info adapter remains available.
- Quantity-based accessory/resale purchases, linked payments and supplier payables, separate from operating expenses; full reversal and purchase-report totals.
- Original eight workflows, phone scanning, reports, exports, accounting, closing and recovery retained.

## Verification completed locally

- 36 passing automated assertions/subtests against PostgreSQL/PGlite, reporting/export code, provider-contract fixtures and safe frontend configuration.
- More than 500 handset records with full report/Excel accessibility.
- Required sample-day mathematics still pass in isolated tests: cash closing 99,500 and operating result -3,500.
- Production browser checks: no anonymous business data, no sample figures, disabled unconfigured Google button, persistence of the setup lock on refresh, activation guide, and 390px layout.
- Authenticated UI lifecycle checks with **intercepted fake endpoints**: no dashboard without server confirmation, launch lock shown, opening submission retains its UUID/payload after a simulated committed-but-lost response, token renewal preserves an open form, reconnect refreshes without clearing it, and an independent mobile browser/reload loads the same simulated cloud state.
- Production build succeeds; bundle scan rejects training party/dummy TAC fixtures.

None of these local checks claims that live Google OAuth, real Supabase persistence, actual provider access, a physical ChromeOS USB scanner, or Drive delivery has been verified.

## External prerequisites still missing

1. Supabase project `hugcsgdzcudtarncassh` now exists and its public client settings are configured. The auth settings endpoint responded HTTP 200, with Google disabled. The latest anonymous snapshot check returns HTTP 401 (function permission denied), and the production launch table is present. The proprietor reports that the authorized owner SQL has been applied. Anonymous handset and owner-config selects returned no rows; full live RLS inspection still requires an administrator query. No privileged migrations were applied using the publishable key. Administrator actions require Supabase SQL Editor or a trusted admin connection.
2. Apply both migrations and the exact owner SQL to production and a separate staging project.
3. Create/configure a real Google OAuth client and redirect URLs.
4. Obtain the provider-issued HiCellTek key and configure it through backend secrets; confirm a real supported-TAC response and cache reuse. No provider key, live request, credits or subscription is active or verified here.
5. Configure a trusted unattended closing/backup scheduler and actual off-site recovery files. Restore/reconcile a real file in staging.
6. Complete Google-owner/unauthorized-user, browser restart, second-device, network ambiguity, concurrent sale and actual ChromeOS scanner checks.
7. Record real evidence using privileged launch-verification functions. Only then activate production and confirm the owner's real opening balances.

## Device access configuration

The existing public Sites URL is retained without a ChatGPT login gate. Standard Supabase Google OAuth PKCE, persisted browser sessions and automatic token refresh are used. Successful transactions remain authoritative in PostgreSQL and can be loaded by each authenticated device; draft/unknown-commit recovery remains device-local. Token renewal for the same owner no longer resets the workspace. Visible pages refresh on resume/reconnect/focus and once per minute, without overlapping background refreshes or interrupting a pending save.

The supplied `supabase/check-access.sql` is an optional read-only administrator audit of RLS and owner setup. It does not replace policies, change data, or bypass launch checks. No VPN, network isolation, device registration or per-device database configuration is required. See `/DEVICE-ACCESS.md` for the one-time OAuth settings and device instructions. Google remained disabled at the latest real endpoint check. No privileged OAuth/session settings are available through the public client key.

## Minimal next action for the owner

Enable the Google provider using the owner’s Google OAuth client and the exact callback/redirect URLs in `/DEVICE-ACCESS.md`. Keep Supabase simultaneous-device sessions enabled, then test the authorized login from two devices. Do not rerun completed migrations. Keep the database password, service-role/secret key, Google client secret, refresh token and IMEI key out of chat. Full instructions are in [GO-LIVE.md](../public/GO-LIVE.md).

Until those steps pass, the application must not be described as production-ready and must not accept real trading transactions.
