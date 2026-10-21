# PATNI MOBILE ZONE — activate the real shop

Email-code owner login is available as an alternative to Google OAuth. Follow [Email login setup](/EMAIL-LOGIN.md): apply migration 003 and display the code in your Supabase email templates. The working dashboard now uses a simple, audited owner startup step instead of the former ten-item technical approval checklist. Cloud sign-in, mail delivery, model lookup and backups must still be reported honestly; they have not all been verified in the live project.

For ordinary browser/device access, use the shorter [Device access guide](/DEVICE-ACCESS.md). No ChatGPT account or per-device database configuration is needed.

Opening save error **UPDATE requires a WHERE clause** is fixed by [migration 004](/database-setup/004_safe_updates.sql.txt). Apply only that repair and retry the same pending request; do not reset or re-enter opening data.

## One-time service setup

### 1. Apply the Supabase schema

The shop project is `hugcsgdzcudtarncassh`. Open it in https://supabase.com/dashboard. Keep the database password in your password manager; it is not the application's Google login.

The public project URL and publishable client key are configured for the frontend. Public client keys belong in the frontend; access still depends on database RLS and owner authorization. **Do not send a service-role key, database password or secret key in chat.**

Open the complete SQL at https://patni-mobile-zone.digiguider.chatgpt.site/database-setup/ . Both migrations have browser-readable full code, a Copy button and SQL downloads. Run `001_core.sql` and then `002_production_launch.sql` in Supabase SQL Editor, each as a separate complete query. Do not rerun `001_core.sql` against an existing populated database. Run `supabase/owner-setup.sql` as administrator to register the Google owner you provided. No test data is inserted by these files.

For safe testing, create a second, separate Supabase project. Apply the same migrations, register the owner there, and set only that project's `launch_control.environment` to `STAGING` using SQL Editor. Production must remain `PRODUCTION`.

### 2. Email login or optional Google sign-in

Email-code login does not need Google OAuth credentials. Use `/EMAIL-LOGIN.md` for that setup. If retaining Google login, it requires your own Google Cloud project and OAuth client. Follow the official Supabase instructions at https://supabase.com/docs/guides/auth/social-login/auth-google.

Use the exact callback URL shown in your Supabase Google provider configuration; for this project it is `https://hugcsgdzcudtarncassh.supabase.co/auth/v1/callback`. Set the application's redirect/Site URL to:

https://patni-mobile-zone.digiguider.chatgpt.site/

Store Google's OAuth client secret in Supabase Authentication → Google provider configuration, not in browser code or chat. Keep only Google sign-in enabled for business accounts. Add the owner as a consent-screen test user if Google requires it for a testing-mode OAuth application. In production, complete Google's applicable publishing/verification requirements.

The database authorizes only the configured, confirmed Google owner. A different Google account cannot assign itself ownership. After first successful login, pin `owner_config.owner_id` to the owner's Auth user UUID for an additional identity check.

### 3. Obtain a real IMEI API key

The backend supports **HiCellTek** and the previously supported IMEI.info adapter. Neither is active until you configure a valid credential and a real lookup succeeds.

HiCellTek official registration/documentation:
https://hicelltek.com/en/imei-api/

Use **Request an API Key**, enter your business email/name and inventory use case, and wait for the provider's response. The provider currently advertises 100 free requests/month; its detailed page lists Starter at €19/month for 2,000 requests, Pro at €49/month for 10,000, and Business at €149/month for 50,000. These are the provider's published figures checked during this implementation; confirm them before purchasing. Another overview page uses different pricing language, so do not infer a contract or per-request rate. No paid subscription has been purchased and no API quota has been verified for your account.

The free tier may be enough when only distinct unknown TACs are looked up. A batch of 500 phones does not require 500 API calls if models are repeated or mappings are cached. Actual coverage must be tested using representative handset TACs. The service does not guarantee that every model/TAC is covered and is not proof of a handset's authenticity, ownership, blacklist status, color or actual storage.

The latest live endpoint check returned 404: `tac-lookup` has not been deployed. Use the browser-based [complete function deployment instructions](/IMEI-SETUP.md) and [single-file editor copy](/function-setup/). The CLI remains an alternative. In the project's Edge Function Secrets screen, add:

- `IMEI_PROVIDER`: `hicelltek`
- `IMEI_API_KEY`: the provider-issued key
- `IMEI_DAILY_LIMIT`: your approved daily attempt cap, for example `20`
- `APP_ORIGIN`: `https://patni-mobile-zone.digiguider.chatgpt.site`

Keep `IMEI_API_KEY` only in backend secrets. HiCellTek receives the eight-digit TAC via an authenticated POST. A successful brand/model mapping is saved in PostgreSQL. Failures show Model Not Found and allow manual entry. Repeat Model does not invoke the provider. Settings shows a successful request date and provider-reported remaining usage only when actually available; unknown usage is labeled unknown.

### 4. Configure backups and closing

The included `scripts/close.mjs` and `scripts/backup.mjs` run on a trusted scheduler independently of your Chromebook. Example GitHub Actions scheduling is included in `.github/workflows/operations.yml`; it does not start automatically on this Sites host.

Use the scheduler's secret manager for the Supabase service-role key and Google Drive OAuth credentials. These are never public frontend settings. For Drive copies, authorize an app-accessible backup folder with the owner's consent. Detailed steps are in SETUP.md.

Run a manual scheduled job, confirm a real dated file and successful `backup_runs` record, then restore that backup to the separate staging project. Reconcile every wallet, inventory total, debt and P&L before relying on automatic recovery. Configure scheduler failure alerts. Supabase-managed backups/PITR depend on your paid/free plan; confirm what your plan actually provides.

## Simple owner startup and service verification

Apply migration 003. A confirmed owner email or Google session can select **Start shop setup** on the dashboard, or **Enable shop work** if opening balances already exist. The server checks owner identity, enabled RLS and balanced journals, audits the action and enables opening setup. All normal transaction safeguards remain.

The former ten-item verification list is no longer a mandatory approval gate. The original verification records remain available and are not marked passed by owner startup. Keep checking real sign-in, persistence across devices, concurrent transactions, exports, scanner behavior and backup restoration before relying on them. The app does not claim an unconfigured provider or backup service is working.

## Enter opening balances once

Sign in with the authorized owner, select **Start shop setup**, then open **Opening balances**.

- Enter existing Cash, Bank, Easypaisa, JazzCash and Other balances. Blank means zero.
- Add each existing box-pack/used handset by its actual IMEI, model, storage and original cost.
- Add outstanding supplier payables and customer receivables. Do not also create a new sale/purchase for those opening debts.
- Check the opening business date, review all totals, and confirm once.

The complete opening set saves atomically with retry protection. Any invalid/duplicate IMEI rejects the whole set. It cannot overwrite an existing ledger. Opening handsets become available stock without a new purchase. Opening wallet values establish the initial balance without new Cash In; opening debts do not create revenue, expenses or money movement. Zero balances are explicitly confirmable. Recovery imports preserve opening provenance and lock trading for re-verification.

## First real handset and sale — after go-live

1. Stock In → New Model → scan the phone's real IMEI.
2. Confirm the returned/manual Samsung Galaxy A07 model, select **64GB**, and enter **Rs. 37,000** cost.
3. If you owe the supplier, identify them and select supplier payable. Add only money actually paid. Save and wait for cloud confirmation.
4. Open Total Stock → Samsung → Galaxy A07 → 64GB and verify the exact IMEI.
5. Sale → scan the same IMEI → enter **Rs. 40,000** sale price.
6. Enter actual payment received, confirm the IMEI/value and save.
7. Verify SOLD status, one sale, **Rs. 3,000 gross profit**, the actual payment in the chosen wallet, and any unpaid customer receivable.

## USB scanner on Chromebook

Connect it by USB/adapter, configure USB HID keyboard mode and an Enter or Tab suffix, open the appropriate scan field and scan the IMEI label. In Repeat Model, brand/model stay locked; storage and cost remain editable. Wait for each confirmation. A busy/disconnected scan is explicitly rejected and must be retried. An unconfirmed request keeps its original UUID; use Retry / confirm instead of typing the transaction again.

## Recovery after Chromebook failure

Open the same application URL on the replacement device and sign in as the same verified owner. Confirmed data comes from Supabase. Device replacement does not require importing a backup. A database disaster is different: restore a verified backup into a fresh project, reconcile it, reconfigure service secrets and OAuth, re-verify launch checks, and switch the app connection only afterward.

## Current delivery status

The frontend includes email-code login and owner startup. The cloud administrator must apply migration 003 and the email templates; the publishable key cannot make these administrative changes. Local automated checks and browser fixtures do not prove real email delivery, actual live financial saves or backups. No fictional verification results have been inserted.

For the owner-requested reset of checked test entries to zero before real stock, use [Clean start instructions](/CLEAN-START.md). This is explicit administrator maintenance, not a normal migration.

Missed a payment on stock already saved? The [purchase payment update](/PURCHASE-PAYMENTS.md) adds a linked payment without adding stock again. Apply migration 006 before recording those payments; install it on backup-restore destinations too.

To edit a handset or model folder, use the [combined stock editing and payment update](/STOCK-EDITING.md). It also installs the previously shared payment update.

Latest owner-requested update: [compact forms, corrections and authorized fresh start](/FINAL-UPDATE.md), with [hisab kitab / reporting map](/hisab_kitab.txt).
