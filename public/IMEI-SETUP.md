# PATNI MOBILE ZONE — IMEI lookup setup

The owner reports receiving an **IMEICheck** key and caching permission. The key's validity, live provider requests, pricing and quotas have NOT been verified. The current backend adapters support **HiCellTek** and **imei.info**; a separate IMEICheck adapter still needs that provider's exact official documentation. Do not substitute another provider merely because its name is similar.

Store the key ONLY in **Supabase → Edge Functions → Secrets → `IMEI_API_KEY`**. Keep `IMEI_PROVIDER=disabled` until the correct adapter is installed; setting a key alone does not activate a new provider. Set `APP_ORIGIN=https://patni-mobile.netlify.app`. Never paste the key into chat, browser code, GitHub or Netlify `VITE_` variables.

Barcode input, manual model entry and Repeat Model do not need a provider key. Complete opening balances, enter the first handset's model/storage/cost manually and save it. Repeat Model reuses the confirmed model for further IMEI scans, without API calls. Wait for each cloud confirmation.

## 1. Deploy the function using your browser

1. Open your Supabase project `hugcsgdzcudtarncassh`.
2. Go to **Edge Functions** and choose **Deploy a new function / Via Editor** (the label may say Create function).
3. Name the function **tac-lookup** exactly.
4. Open this complete, single-file TypeScript code:
   https://patni-mobile.netlify.app/function-setup/tac-lookup.ts.txt
5. Replace the editor's `index.ts` starter contents with the COMPLETE code, then deploy. This is Edge Function code, NOT SQL. Do not paste it into SQL Editor. The supplied file already includes its shared helpers; no additional local files are required. The npm imports are server dependencies and stay at the top.
6. Keep **Verify JWT** enabled. The app sends the signed-in owner's session token; the function additionally verifies `is_owner()` against your database. Both confirmed email-code and Google owner sessions are supported. Do not replace owner authorization with public access.

Your function endpoint will be:
`https://hugcsgdzcudtarncassh.supabase.co/functions/v1/tac-lookup`

The public/publishable key can call configured services, but cannot deploy functions. This Dashboard step requires the project administrator. No new database migration is needed if 001–004 are installed.

## 2. Check the backend before obtaining a provider key

In PATNI MOBILE ZONE, open **Settings → IMEI lookup & scanner → Check lookup connection**.

Without a provider key it should report **Backend connected · provider key still needed**. This confirms the function can authorize your owner session and query its configuration; it does NOT claim a working external provider. The status check makes no external IMEI API requests.

If it still says the backend is missing, confirm the project and exact function name. If the browser cannot reach it, check the function's Logs for boot/import errors, verify the allowed origin below, and confirm your network can reach Supabase.

## 3. Obtain and securely configure a real provider key

Supported adapters: HiCellTek and IMEI.info. Start with the official HiCellTek API registration/documentation:
https://hicelltek.com/en/imei-api/

Use the provider's Request an API Key process. Confirm current coverage, pricing and quota with the provider; no key, subscription or free quota is currently verified for this shop. Do not paste credentials into chat or browser source.

After the provider issues your key, open **Supabase → Edge Functions → Secrets** and configure:

| Secret | Value |
| --- | --- |
| `IMEI_PROVIDER` | `hicelltek` |
| `IMEI_API_KEY` | Your provider-issued key |
| `IMEI_DAILY_LIMIT` | Your chosen daily attempt limit, e.g. `20` |
| `APP_ORIGIN` | `https://patni-mobile-zone.digiguider.chatgpt.site` |

The current function defaults to this application's canonical origin when APP_ORIGIN is absent, and normalizes a trailing slash if supplied. Supabase automatically provides its own URL/anon/service-role settings inside hosted functions; do not copy service-role credentials into frontend settings. Secrets are read on the server and are not returned by the status endpoint.

## 4. Verify a real lookup

1. Check lookup connection again. **Credential configured** confirms presence only; it does not validate the key.
2. Stock In → New Model → scan one real, valid IMEI from a supported handset → Lookup.
3. Confirm the returned brand/model matches the handset. Enter storage and cost yourself.
4. After a successful provider response, Settings should show its real last-success date. Remaining requests are shown only when the provider reports them.
5. Look up another IMEI with the same TAC to verify the saved mapping is used. Repeat Model must not call the provider.

Lookup never guesses an unknown model. Provider absence, quota errors and unsupported TACs leave manual entry available. TAC lookup identifies brand/model where covered; PTA approval, blacklist status, ownership, physical condition, storage and color are not established by this integration.

## CLI alternative for a developer

From the project checkout, authenticate the Supabase CLI locally and deploy:

```sh
supabase functions deploy tac-lookup --project-ref hugcsgdzcudtarncassh
```

Keep Supabase access tokens and provider keys in the CLI's secure authentication/secret flow, never in chat, source files or command history.

Official references:
https://supabase.com/docs/guides/functions/quickstart-dashboard
https://supabase.com/docs/guides/functions/auth-headers
