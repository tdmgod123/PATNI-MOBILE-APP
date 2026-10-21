# PATNI MOBILE ZONE — use any device

Open the same address on your Chromebook, phone, Windows laptop or other computer:

https://patni-mobile-zone.digiguider.chatgpt.site/

Enter your owner email, choose **Send login code**, then enter the emailed code. Google sign-in remains an optional alternative. No ChatGPT account, VPN, network setup, database key or special browser configuration is required on each device.

## What follows you

Confirmed stock, sales, purchases, expenses, pending phones, balances and cashbook records are stored in the shop's Supabase PostgreSQL database. Signing in on another device loads those same cloud records. No database import or restore is needed just to change computers.

Sessions persist in each regular browser and refresh automatically where browser settings permit. A new browser or private window requires Google sign-in again. Clearing browser storage signs you out; it does not delete confirmed cloud records. Installed PWA and regular browser windows use the same cloud database, but may have separate sign-in sessions on some mobile platforms.

The app refreshes confirmed records when you return to its window, resume a visible mobile page, reconnect to the internet, and every minute while visible. Use **Refresh cloud records** for an immediate check. Concurrent sales and repeated submissions are validated by the database.

## Before switching devices

Finish the current entry and wait for **Cloud confirmed**. An unsaved form or an unconfirmed transaction is retained only on the device where it was entered; it is not a synchronized business record. If a transaction is awaiting confirmation, resolve it on that device before re-entering anything elsewhere.

Internet is required to confirm transactions. The installed app caches its interface, not the business database. A failed connection never counts as a successful save.

## One-time owner setup

For email-code login, apply the one-time database update and email template changes in [Email login setup](/EMAIL-LOGIN.md). The Google settings below are optional; they are not required for email-code login. These settings are applied once for the shop, not repeated for every device:

1. In Supabase Authentication > URL Configuration, set the Site URL and allowed Redirect URL to `https://patni-mobile-zone.digiguider.chatgpt.site/`.
2. Create a Google OAuth Web application client in Google Auth Platform. Set the JavaScript origin to `https://patni-mobile-zone.digiguider.chatgpt.site` and the redirect URI to `https://hugcsgdzcudtarncassh.supabase.co/auth/v1/callback`.
3. Enable Google in Supabase Authentication > Sign In / Providers and save that client's ID and secret there. If Google uses Testing mode, add the owner as a test user. Client secrets belong only in provider settings.
4. Keep Supabase sessions configured to permit simultaneous device sessions. Do not enable single-session-per-user restrictions for this shop.
5. Keep the applied owner-only RLS policies enabled. A public website and a publishable client key do not grant access to private business records.

Official Google setup: https://supabase.com/docs/guides/auth/social-login/auth-google

## Install an optional app shortcut

- Chromebook/Windows: open the address in Chrome or Edge and use **Install app** when available.
- Android: Chrome menu > **Install app** or **Add to Home screen**.
- iPhone: Safari Share > **Add to Home Screen**.

Installation is optional; the browser address always works while the hosting service is available. Hosting and Supabase plan availability still apply.

## Current commissioning status

The app’s public client connection is configured. Email-code login and simple owner startup require migration 003 and the email templates described in `/EMAIL-LOGIN.md`. Real email delivery, actual second-device login, automatic model lookup and off-site backups have not been verified by the developer. Owner startup preserves those verification results; it does not mark incomplete services as working.
