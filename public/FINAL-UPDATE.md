> Fresh Start ke liye is purani note ki reset instructions superseded hain. [Current same-project procedure](SAME-PROJECT-FRESH-START-ROMAN-URDU.md) follow karen. Naya project nahi chahiye; backup verification aur nayi final approval ke baghair reset nahi chalega. Current maintenance downloads helpers install karte hain, reset nahi.

# Owner-requested final update

The owner explicitly authorized all real and test business entries to be reset **after backup**. No administrator credential is available to this workspace; packaging or deploying this code has not reset the live Supabase database.

1. Download **Backup & Restore → Export all data** privately. Resolve unknown saves and close other app tabs/devices.
2. To keep existing records and only install features, run [complete-business-update.sql.txt](/database-setup/complete-business-update.sql.txt) in Supabase SQL Editor as the project administrator. It installs 006–008 after existing 001–005 and does not reset data.
3. For the authorized clean start, run the ENTIRE [final-fresh-start.sql.txt](/maintenance/final-fresh-start.sql.txt) instead. It includes the same update and creates a private archive before clearing all business records. It keeps owner login, schema, RLS, settings and TAC cache. Its fixed request ID prevents the same file deleting subsequently added records on retry.
4. Confirm the SQL receipt has zero stock/events/wallet entries/balances and one private archive. Refresh the app on every device. The reset epoch clears stale drafts; all dashboard money/stock/debts should be zero, with zero opening already explicitly confirmed by this administrator operation.
5. Add only intended real stock. Record actual payments only. Use Edit piece for acquisition details; reports provide Edit/Remove for active source records. Remove is an audited cancellation, with dependency guards; it does not erase financial history.
6. Dashboard Cash / Cashbook account cards provide **Correct balance**. Set the verified actual balance and a reason. This posts the difference against equity, without changing sales/profit.

[hisab_kitab.txt](/hisab_kitab.txt) explains all reporting and accounting flows. Optional reference/notes/due-date/contact/colour fields and zero counters are removed from routine entry screens. Desktop forms show details and payment/confirmation alongside each other; small screens use three explicit steps rather than hiding inputs or forcing unreadably small fonts. Very small windows, browser zoom, validation messages or assistive display settings retain safe overflow rather than cutting fields off.

Backups/restoration now require migrations through 008. Old standalone migrations 006/007 must not be reapplied after 008; use the current complete update when needed. Use the latest regenerated GitHub/Netlify packages, not the previous ZIPs.
