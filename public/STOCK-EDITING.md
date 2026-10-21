# PATNI MOBILE ZONE — stock editing and missed payments

The current combined update installs purchase payments (006), stock editing (007), and audited report/wallet corrections (008). You can run it if the payment SQL has not been applied, or if 006 is already installed. It preserves existing inventory, purchases, payments, owner login and financial history. It does not reset stock or post any payment automatically.

## Enable once

1. Download **Backup & Restore → Export all data** and keep the JSON safely.
2. Open [the complete combined SQL](/database-setup/stock-and-payments.sql.txt) and copy ALL the code.
3. In [your Supabase SQL Editor](https://supabase.com/dashboard/project/hugcsgdzcudtarncassh/sql/new), start a new query as the project administrator (`postgres`), paste the entire code and Run.
4. Refresh the app. Stock Report and Used Stock Report have one **Edit piece** action; Purchase Report has **Record payment** for purchases with an amount still to record.

Administrator access is not available through the public key provided to the developer. You apply this schema update in your own project; no passwords or service-role keys need to be shared.

## Edit a handset or model folder

Open a model folder in **Stock Report**, or open **Used Stock Report**. Click an available/pending phone or its IMEI to open **Edit handset** directly. **History** is a separate action for audit and reversals. Model folders are for browsing; duplicate bulk Edit Folder controls have been removed.

- **Edit piece** opens that handset. Available and pending phones are supported.
- Edit each handset using its **Edit piece** action. Financial reports additionally expose audited Edit/Remove controls for active source entries.
- Tick only the fields to change, enter their new values, supply a reason, check the selected phones and before/after stock value, and click **Save changes**.
- Changing brand/model/storage moves the selected phones into their corrected model folders without creating new phones.
- **Purchase cost** adjusts inventory value and any relevant supplier payable, using an audited accounting adjustment. It does not create a payment, sale or operating expense.
- **Expected selling price** is a suggested price. Scanning that phone in Sale prefills the suggested price; you can change it and must still confirm the sale and actual payment.
- IMEI identifies the physical handset. Edits retain that identity and its original acquisition date.

The app checks the latest cloud revision before saving. If another device changed a selected phone, review the refreshed values and save again. All selected edits commit together or none do. Keep the same retry ID if a save response is lost.

Sold phones are protected from stock edits. Correct their sale through the audited return/reversal workflow. A cost below the amount already paid requires payment/refund correction first. Closed business dates require reopening with a reason before backdated corrections.

## Audit and corrections

Click **History** beside the handset to view edit reasons and before/after values. Edit events and audit rows remain in the cloud. Reverse the most recent active edit first when undoing changes; linked payments may need correction first. An edit reversal restores fields and inventory/payable values without inventing Cashbook movements. Reverse related edits/payments before reversing the original stock acquisition.

Historical inventory and purchase reports use values at the selected cutoff. A sale's cost/profit uses the actual cost recorded when that sale was posted. A later edit after an audited return does not rewrite the previous sale's profit.

## The two missed purchase payments

Keep all 9 saved phones. After enabling this update, open **Purchase Report → All time → Record payment** on each of the two existing purchases. Choose the account actually used, add only the payment made (or **Pay full** for the remaining amount), tick the actual-payment confirmation and save. The stock count remains 9. See [payment instructions](/PURCHASE-PAYMENTS.md).

## Backups and restoration

Download a fresh backup after important corrections. Restore only into an empty project with all migrations through 008 (including the combined update) installed. Replay rebuilds stock edits, cost adjustments, audit rows and linked payments. Never restore over newer real business records.

## SQL showed Success but editing is unavailable

Click **Check editing setup** or **Edit piece**, then **Check again**. This refreshes the authoritative cloud status and opens the selected edit when confirmed. If it remains unavailable, verify the connected project is `hugcsgdzcudtarncassh` and run the [read-only diagnostic SQL](/database-setup/check-stock-editing.sql.txt) in that project. Share only its five boolean results; no passwords, tokens or shop records are required. Missing/false values mean the connected database has not installed the full update or an older function was reapplied. Run the entire combined update, then check again. Existing phones/payments are preserved.

IMEI is read-only in this edit form. Brand, model, storage, purchase cost, expected selling price and the other listed fields are editable. For an incorrectly entered IMEI, review its linked history and use the audited correction/re-entry workflow; do not overwrite a handset identifier in SQL.

See [FINAL-UPDATE.md](/FINAL-UPDATE.md) for the owner-authorized fresh start and [hisab_kitab.txt](/hisab_kitab.txt) for the complete reporting map.
