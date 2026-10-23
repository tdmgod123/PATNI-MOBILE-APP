# Slow internet, offline entries and a second login email

This update was prepared for the owner's GitHub/Netlify project. It has NOT changed the live Netlify deployment or Supabase database. No records or balances are reset by this update.

## Install on the existing shop

1. Export your current cloud business backup privately. Resolve any old Retry/confirm request. Finish or save the current form. Do not clear browser site data.
2. Supabase project administrator: run the ENTIRE `public/database-setup/add-second-email.sql.txt` in the SAME project's SQL Editor. It installs migration 009 and authorizes `mobilepatni88@gmail.com`, preserving `memonboy700@gmail.com`. Both have full access to this one shop. RLS and verified-email checks remain enabled. This is NOT a reset script.
3. Upload the supplied changed files at the SAME paths in your own GitHub repository, then commit to the Netlify production branch. All previous source files remain. Netlify must successfully build `npm run build` and publish `dist`.
4. Open the SAME Netlify URL online. Reload/reopen once for the updated service worker, then confirm the button “Work offline / slow internet” appears. Complete one successful owner sign-in and cloud refresh on EACH device and wait for **Offline app ready** before relying on offline reload.
5. Sign in with each email in separate browser profiles/devices online. Verify the same known IMEI and balances. SMTP must deliver codes to the second address; if Supabase says email address not authorized, configure real custom SMTP (the built-in mailer can be limited to project-team recipients). Never share passwords, login codes or server secrets in chat.

## Daily offline/slow-internet operation

- When internet is slow but connected, choose **Work offline / slow internet**. This explicitly holds entries on the current device; it avoids waiting for every server round trip. When disconnected, supported new entries queue automatically.
- Stock In / Used Stock In accept manual Brand/Model and Repeat Model scans. Each accepted local entry shows **awaiting cloud sync**. The device queue shows all retained requests and durable IDs.
- Supported queue transactions: stock, sale against last confirmed available/pending stock, pending/restock, expense, balance/advance/loan, settlement, transfer and accessory purchase. The server validates each again at sync.
- A handset already awaiting sync cannot receive another local operation. Sync newly received stock before selling it in the app. This intentionally prevents offline duplicate sales and guessed availability.
- Reports/stock/cash/profit show the LAST CONFIRMED database records. Queued entries are excluded. Do not treat a queue receipt as cloud confirmation or a current multi-device stock count.
- Choose **Reconnect & sync**, with internet available, or **Sync now**. Keep the page open until the queue is zero and cloud records refresh. Automatic sync also runs when online/resuming, unless you selected Work offline.
- Slow/failed network responses retain the SAME payload and UUID. A request that committed before its response was lost is retried idempotently; it does not create a second payment/IMEI.
- A database conflict, changed stock on another device, closed business date, expired/revoked authorization or ledger reset pauses the queue for review. No transaction is silently changed, redated or discarded. Retry the same request after resolving the underlying problem. Safely rejected requests can be removed after a cloud check; uncertain requests need confirmation first.
- The original selected business date stays in the payload. If reconnection is on another business day or the original day was closed, server date/closing rules can require an explicit online review; the app never shifts it silently to today. Cloud report time is the server commit time; device queue creation time is shown separately.

## Data safety and limits

First sign-in, email-code delivery, initial download, live IMEI API lookup, opening setup, corrections/removals, physical wallet adjustments, closing and restoration need internet. Existing reports can be viewed from the last owner-authorized local snapshot. Remembered login and local cache must already exist. A second device cannot see UNSYNCED entries stored only on the first device.

Use **Export device queue** before changing computer/browser, clearing site data or doing a reset. This sensitive file is a recovery record of unconfirmed requests and their IDs, NOT an ordinary cloud backup. There is no automatic queue-file import; a developer must check those exact IDs against the cloud before recovering them. Never re-enter uncertain requests as fresh transactions. Do not upload business backups/device queues into GitHub or Netlify.

IndexedDB is durable browser storage, but disk failure, clearing site data or device loss can remove unsynced records. Persistent-storage permission is requested where supported; it is not a hardware backup guarantee. Sync regularly and keep the device queue export privately when operating offline for an extended period. Use a normal browser profile, not Incognito for daily offline work.

Offline cache is tied to this project and the previously authorized user on this device. Local snapshots can remain readable without a live authorization check until reconnection; protect physical device access and sign out on shared devices. Backend authorization is rechecked before any queued write. An online access rejection disables cached workspace access. TAC API responses are not added to the offline snapshot cache; provider terms still govern the separate existing server TAC cache.

## Why Sales −45,000 and Profit −500 can appear

If a Rs.45,000 sale with Rs.44,500 cost is posted on one business date and removed on the next, the removal day has sales −45,000 and gross profit −500. Both days combined net to zero, cash sale/refund net to zero, and the handset becomes available again. This is an audited reversal, not a second purchase or expense.

Dashboard now labels **Today's net sales** and explains the day's reversals and all-time totals. Removal shows original sale date and correction date. Correct accidental entry dates only after reviewing whether the original day is still open. Do not hide a real refund by forcing totals to zero. If ALL-TIME net sales/profit remain negative for a single fully reversed sale, export the backup and investigate its exact event IDs; this update does not edit or guess your live records.
