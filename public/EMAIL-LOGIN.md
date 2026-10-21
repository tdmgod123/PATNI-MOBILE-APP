# PATNI MOBILE ZONE — email-code login

The owner can sign in with a code sent to their authorized email. Google OAuth is optional. This does not require a Google Client ID or Client Secret, and entering the email code does not depend on a callback redirect to localhost.

If opening confirmation reports **UPDATE requires a WHERE clause**, apply only the [repair migration 004](/database-setup/004_safe_updates.sql.txt), then use Retry / confirm on the original device. See [recovery instructions](/OPENING-REPAIR.md).

## One-time setup in your existing Supabase project

1. Open SQL Editor and run the COMPLETE update at:
   https://patni-mobile-zone.digiguider.chatgpt.site/database-setup/003_owner_access.sql.txt
   Apply it after the already-installed 001 and 002 migrations. Do not rerun 001 or 002. The update preserves business records, existing owner configuration, RLS policies, unique IMEIs and atomic accounting. It permits the configured, confirmed owner to use email-code authentication and start the shop without the former technical approval checklist.
2. Under Authentication > Emails > Templates (sometimes Authentication > Email Templates), edit BOTH **Magic Link** and **Confirm signup** templates. Include the token in the email body:

   ```html
   <h2>PATNI MOBILE ZONE</h2>
   <p>Your login code:</p>
   <p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
   <p>Enter this code only in PATNI MOBILE ZONE. Do not share it.</p>
   ```

   Use a subject such as `PATNI MOBILE ZONE login code` and save both templates. The token placeholder is filled by Supabase; never type a real code into a template. A ready-to-copy HTML fragment is at `/database-setup/email-code-template.html.txt`.
3. Keep the Email provider enabled and **Confirm email** enabled. The latest public check reported Email enabled and automatic email confirmation disabled. Only Supabase-confirmed owner email sessions can access the shop.

## Sign in

1. Open https://patni-mobile-zone.digiguider.chatgpt.site/
2. Enter the owner Gmail already registered in `owner_config`.
3. Choose **Send login code**. Check inbox/spam, enter the latest code and choose **Verify code and sign in**.
4. The app loads business records only after Supabase confirms owner access. A successful email-code check alone cannot authorize another email as owner.

On a new device, use the same address and owner email. Regular browser sessions remain signed in where browser settings allow it. Unsubmitted forms and unknown-commit recovery stay on their original device; confirmed records live in PostgreSQL.

## Start shop work

The former ten-item technical approval checklist is removed from the working dashboard. On first authorized access, select **Start shop setup**. Confirm real opening cash, bank balances, existing phones and debts once; explicitly confirm zero if starting empty. Opening values are not new sales, purchases or expenses. Then the eight working modules become available.

If opening setup was already completed, the button is **Enable shop work**; it does not replace existing records. Owner startup is audited and does not mark untested services as verified. RLS, owner authentication, duplicate IMEI protection and transaction validation remain active. Backend health checks reject unbalanced journals or disabled RLS.

Automatic model lookup and scheduled backup delivery still show their actual status in Settings; enabling shop entry does not claim those services are connected or tested. Manual brand/model entry and manual backup download remain available. Create a backup after a confirmed session and verify recovery before relying on it.

## If the email does not arrive

Supabase's built-in email service has strict rate limits and generally sends only to project-team email addresses. It is not a general production SMTP service. If your owner Gmail is not eligible or delivery/rate errors occur, configure custom SMTP in Supabase Authentication email settings using your mail provider's credentials. Never put SMTP passwords in browser code or chat. Real email delivery has not been verified by the developer; send the first code using the app.

If an email contains only a sign-in link, complete BOTH template changes above so it displays `{{ .Token }}`. Request one fresh code after saving. Requests are rate-limited; do not repeatedly press Send.

Official instructions:
https://supabase.com/docs/guides/auth/auth-email-passwordless
https://supabase.com/docs/guides/auth/auth-smtp
