# Repair “UPDATE requires a WHERE clause”

This error came from a missing WHERE predicate in the supplied database function, not your opening amounts. Supabase's safe-update protection rejected its final opening-status update. The RPC is atomic: that failed attempt does not commit its opening records. Existing records from other confirmed transactions remain intact.

1. Keep the original browser/device and pending opening request. Do not discard it, clear site data, or enter the balances again under a new request.
2. Open the shop project in Supabase SQL Editor > New query.
3. Copy the COMPLETE repair SQL from:
   https://patni-mobile-zone.digiguider.chatgpt.site/database-setup/004_safe_updates.sql.txt
4. Run that complete script once and wait for Success. Do not rerun migrations 001, 002 or 003. Reapplying 004 is safe if needed.
5. Return to the existing opening screen and choose **Retry / confirm** for the SAME pending request.
6. Wait for **Opening setup is complete**. Verify opening cash/bank, each IMEI and outstanding party balance once. Opening values must not appear as new sales or purchase expenses.

The repair adds `WHERE id=true` to singleton updates in opening setup, settings, the legacy administrator activation function and backup restoration. It replaces function definitions only. It does not delete data, change values, disable safe updates, relax RLS, change authentication, alter grants or bypass accounting validation.

After confirmation, the same request ID remains idempotent: repeating it cannot create another opening set. The database still rejects that ID if reused with different values, and refuses a new opening set over an existing ledger.

If SQL Editor returns an error, stop and share its error text. Do not reset the database. The developer's publishable client key cannot install database function changes; the SQL Editor step must be performed by the project administrator.
