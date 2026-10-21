# PATNI MOBILE ZONE — independent ownership and recovery

Read this first. Prepared from the working source commit `582849201e7e85135e2aec7ac53b401a722897e8` (Sites version 14, 21 October 2026). This handover does not move, reset or change the live business database.

## Latest final update and authorized fresh start

The owner explicitly authorized ALL real and test business entries to be cleared after backup on 21 October 2026. This package has NOT executed that reset or applied migrations to live Supabase. First export your private business backup and close all app tabs. As Supabase project administrator, run the ENTIRE `public/maintenance/final-fresh-start.sql.txt` once in the SQL Editor; it installs the current 006–008 update, archives existing records privately and clears all business entries atomically. It retains owner login, RLS, schema and TAC cache. The fixed reset request ID protects newly added entries if the same script is retried. Check its zero-state receipt, refresh every device and record a NEW baseline before moving hosting.

For features without a reset use `public/database-setup/complete-business-update.sql.txt` instead. The hosting move itself does not reset data. `public/FINAL-UPDATE.md` contains the complete update steps and `public/hisab_kitab.txt` maps all reports/accounting. Latest code adds audited Edit/Remove, actual wallet balance correction, clearer compact forms and mobile steps. 74 automated tests and local browser workflows passed; this does not certify live migrations, production backup restoration or connected IMEI provider status.

## Aapke liye seedha jawab

Website ka address, website ka code, aur business ka database teen alag cheezen hain. Abhi address/hosting Sites par hai. Confirmed business records Supabase project `hugcsgdzcudtarncassh` mein hain, chat ke andar nahi. App chalne ke liye ChatGPT/Codex/OpenAI API key ki zaroorat nahi. Owner login ab email-code se hota hai; Google optional hai.

ChatGPT account ya Plus subscription band hone par Sites hosting kitni der available rahegi, iski guarantee is handover mein nahi di ja rahi. Aapki safety ke liye source aur backup apne paas rakhein, aur hosting bhi apne account par le jaayein. Sirf domain name badalna, jab hosting kisi aur account mein ho, account-dependency solve nahi karta.

Recommended: **apna private GitHub repository + apne Netlify account ki hosting + apna domain + apna Supabase account + alag database backups**. Domain example/availability ko assume nahi kiya gaya. Hosting, database, SMTP and API plan limits/pricing provider se check karein. Domain renew karna zaroori rahega.

## What is included

- `PATNI-MOBILE-ZONE-SOURCE.zip`: frontend, PostgreSQL migrations 001–008, backend Edge Function, operational scripts, tests, dependency lockfile and setup guides. `START-HERE.md` is this guide; `netlify.toml` configures an ordinary Vite static build.
- `PATNI-MOBILE-ZONE-READY-TO-HOST.zip`: compiled production frontend. `index.html` is at the ZIP root. This is the quickest way to upload the current application to your own static host. It connects to the SAME Supabase project.
- `HANDOVER-MANIFEST.json`: original source commit, included file hashes and package contents.

No live inventory or financial records have been downloaded into these packages. No Supabase administrator/service-role key, database password, SMTP password, Google client secret, provider API key or repository credential is included. The Supabase project URL and publishable key are public frontend configuration; they are not administrator credentials. RLS and server-side owner authorization must stay enabled.

The portable source intentionally excludes the managed Sites `.openai` identity, Git authentication/history and generated sample artifacts. The operations workflow is supplied as `.github/workflows/operations.yml.example` so importing the code does not silently activate a job. Source application code and migrations are unchanged. Fictional fixtures remain only in test/training code; production does not seed them.

## 1. Take ownership before changing hosting

1. Download both ZIPs and this guide to your own computer AND your own Drive/storage account. A chat download link alone is not your permanent backup.
2. In Supabase, sign in to the account that owns the project and confirm you can manage `hugcsgdzcudtarncassh`. Keep owner access and recovery methods under your control. Shop data login and project administrator login are different.
3. Create a private repository in YOUR GitHub account. Unzip the source and upload its contents, including dotfiles and `package-lock.json`. Do not upload passwords, API secrets, database exports or recovery codes. The original `.openai` file is not required.
4. Create YOUR hosting account and keep its login/recovery access. If you register a domain, put its registrar account and renewal billing in your name/account. Protect these accounts with ordinary two-factor authentication and securely keep recovery codes.
5. In the running app, resolve any **Retry / confirm** request before moving. Unsaved forms and unknown-commit retry IDs are browser/origin-local and do not automatically transfer to a different domain. Export a fresh real business backup using **Backup & Restore → Export all data**; save this sensitive JSON privately.

## 2. Quick deployment to your own Netlify account

Use the official Netlify dashboard: <https://app.netlify.com/>. No Chromebook Linux installation is required for this path.

1. Unzip `PATNI-MOBILE-ZONE-READY-TO-HOST.zip` on your Chromebook/computer. Confirm the extracted folder contains `index.html`, `assets/`, `sw.js` and `manifest.webmanifest`.
2. In your own Netlify account, create a site/project using the manual deploy/drag-and-drop option. Upload the extracted frontend folder. Interface labels may change; the folder containing `index.html` is the deployment root.
3. Netlify will supply the actual HTTPS `.netlify.app` address. Record that returned address; this handover does not invent or reserve one.
4. Complete the Supabase URL settings below, then log in at the new address with `memonboy700@gmail.com` and the working email code.
5. Check real stock, IMEIs, purchase payments, balances, Cashbook and historical reports. Do not add dummy transactions to production. Use an isolated test project for create/sell/reverse tests.

This uploads the website shell only. It does not import, copy or migrate the database. Existing confirmed records load from the same Supabase project after owner authorization. Keep the old URL available until the new one is verified.

## 3. Repeatable deployments from your private GitHub repository

Connect the owner-controlled repository to the owner-controlled hosting account.

| Setting | Value |
| --- | --- |
| Node | 24 (project requires Node 22.12+) |
| Install | `npm ci` |
| Build command | `npm run build` |
| Publish/output directory | `dist` |
| Frontend framework | Vite / React, static PWA |
| Public database URL | `https://hugcsgdzcudtarncassh.supabase.co` |
| Public environment variables | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |

The supplied `.env.production` includes only those two public connection settings for the existing project. Host environment variables can override them. Never put a service-role key or any secret into a `VITE_` variable or static file. `netlify.toml` includes the same build settings and a standard SPA fallback.

After a future code change, commit reviewed source to your private repository and let the host build/deploy it. Store a dated source ZIP after important releases. The ready-made deploy ZIP is a snapshot, not a replacement for maintained source/version history.

## 4. Supabase and login when the domain changes

1. In the SAME Supabase project, open **Authentication → URL Configuration**. Set **Site URL** to the new HTTPS app origin. Add the new exact callback/redirect address, usually `https://your-actual-domain/`, to allowed redirect URLs. Keep the old address temporarily during transition. Do not use localhost as the production Site URL.
2. The currently working email-code flow uses `verifyOtp` and does not need Google OAuth. Keep its owner allowlist, email templates and SMTP settings. Changing hosting does not mean disabling RLS, changing owner email or registering a second owner.
3. If using optional Google login, the Google OAuth callback remains `https://hugcsgdzcudtarncassh.supabase.co/auth/v1/callback`. Supabase must allow the new frontend redirect origin. Keep Google credentials in Supabase, never in the frontend.
4. If `tac-lookup` has been deployed, its `APP_ORIGIN` server secret currently accepts a single exact origin. Change it to the new HTTPS origin at cutover and verify CORS/owner authentication. During testing, one origin may be rejected until this is updated. Keep the provider key and TAC cache in Supabase; do not embed a key in the frontend. A hosting move does not activate a missing provider subscription/API key.
5. Install the PWA again from the new address on Chromebook. Confirmed data comes from Supabase. The old origin's app installation/session/drafts are separate; sign in again on the new origin.

Do NOT run migrations 001–008 again against the existing live database merely because the website address changed. No schema migration is necessary for a frontend hosting move.

## 5. Connect your own domain

Buy an available domain in your own registrar account, or use one you already own. Add it to the new hosting project's custom-domain settings and apply the exact DNS instructions returned by that host. Verify HTTPS before changing the production URL. Then repeat section 4 using the final domain.

Your domain can later point to another host without changing the URL your shop uses. Domain ownership alone does not host or back up the application; retain the code, host account and database access too.

## 6. Real business backups and a recovery drill

Code ZIP and business backup JSON serve different purposes. The source ZIP lets someone repair/redeploy software; the business backup holds actual transactions.

- Take a manual **Export all data** backup regularly and before updates. Keep dated copies privately in two places, including one outside Supabase. Do not send customer/financial backups to a public repository or upload them into a static website.
- Supabase managed backups and point-in-time recovery depend on the project's plan. Verify the actual plan and restore procedure; do not assume free daily downloadable backups exist.
- `scripts/backup.mjs` and `scripts/close.mjs` plus the example workflow support unattended operations. They require a configured trusted scheduler and server secrets. No automatic Drive backup is claimed active or tested in your live project by this handover.
- To use the example workflow, configure the documented server secrets in YOUR repository/runner, review it, rename `operations.yml.example` to `operations.yml`, run manually and verify a real dated backup file and successful database status. Do a separate restoration drill before relying on its schedule.
- For full database recovery, also keep managed/native PostgreSQL backup coverage. JSON restores business event history and derived records; it does not contain Supabase Auth users, project configuration or service secrets.

**Restoration drill:** create a separate empty Supabase project; apply migrations 001 through 008 in order and authorize the intended owner; configure login and a separate staging frontend; restore the backup through the app; compare handset counts, individual IMEIs, wallet balances, customer/supplier debts and P&L. Never restore over a live database containing newer events. Do not reset the live project to test recovery. The separately authorized fresh-start operation is described below.

## 7. Give this to any developer or another AI

> This is PATNI MOBILE ZONE, a Vite/React PWA with Supabase PostgreSQL. Start with START-HERE.md, README.md, docs/ARCHITECTURE.md, src/reports.js and supabase/migrations. Confirm the current production source version and deployed schema before making changes. Use a separate test database. Keep owner-only server checks, RLS, unique IMEIs, atomic post_event transactions and retry IDs. Never post purchases/payments twice, count unsold inventory as an expense, or calculate profit from net cash movements. Add a new numbered migration for database changes; preserve event replay and audit history. Run npm test and npm run build; verify relevant browser workflows and backup restoration. Keep all secrets server-side. Do not reset or seed the production database. Deploy reviewed changes through the owner's repository/hosting account.

The developer does not need your ChatGPT login. Give source access and only the minimum required access through your own service accounts. For later technical work, this package is usable by a human developer or an AI coding tool that can read a normal project folder/repository. Codex itself may require its own current account/plan, but the deployed shop application does not require Codex.

## What remains to finish the ownership transfer

The portable files have been prepared and an independent static build can be checked locally. No owner-controlled GitHub repository, Netlify site, domain purchase, DNS change or live Supabase URL change has been performed by preparing this package. Those actions need your own service accounts/access. The original Sites URL continues to be the current deployment until you complete and verify the new host.
