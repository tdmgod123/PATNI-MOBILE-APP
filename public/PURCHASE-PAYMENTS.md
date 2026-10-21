# Record a payment missed when receiving stock

If all 9 phones already appear in Purchase Report, keep those 9 records. Add only the payments you actually made. This update supports both supplier-credit purchases and phones saved without a supplier payable. Payments never add another handset, purchase cost, sale or expense.

## One-time database update

1. Download **Backup & Restore → Export all data** and keep the JSON safely.
2. Open [the complete purchase-payment SQL](/database-setup/006_purchase_payments.sql.txt). Copy ALL its contents.
3. Open [your Supabase SQL Editor](https://supabase.com/dashboard/project/hugcsgdzcudtarncassh/sql/new), start a new query as the project administrator (`postgres`), paste and Run the ENTIRE file. This update changes function definitions and adds a capability flag. It does not reset stock or post payments. It is safe to apply again.
4. Refresh the app. **Purchase Report → Record payment** becomes available on purchases with an amount still to record.

The developer cannot apply this database update with your public key; it requires your project administrator session. No passwords or service-role keys need to be shared.

## Record each missed payment

1. Open **Purchase Report → All time** and find the existing purchase by its IMEI.
2. Click **Record payment**. The app checks the latest cloud purchase, and displays the amount remaining.
3. Choose the account actually used: Cash, Bank, Easypaisa, JazzCash or Other. Add the amount actually paid; **Pay full** fills the remaining amount for that account. Split payments can use multiple accounts.
4. Choose the actual business date of the payment. A closed business date must be reopened with an audit reason before posting to that date.
5. Tick the confirmation that the payment actually happened and **Save transaction**. Wait for cloud confirmation. If the connection fails, retry the same pending request rather than entering it again.
6. The purchase count stays unchanged. Amount Paid and status update on that original purchase, and Cashbook shows the linked payment in the selected account. Any existing supplier payable reduces. If the original receipt had no supplier debt, payment clears the corresponding unallocated acquisition value; it does not invent a new expense or supplier balance.

## A negative cash balance

With zero opening cash and no recorded receipts/funding, actual Cash payments make the ledger negative. That is different from a profit/loss calculation. Reconcile the real starting cash and funding separately. Do not create fictional sales or money receipts just to make the balance positive.

## Corrections and recovery

A payment has its own permanent event ID and can be reversed with a reason from its IMEI/payment history. Reverse linked purchase payments before reversing the original purchase. Backups replay these linked payments and reversals on an empty database with migration 006 installed. Existing owner checks, RLS, duplicate protections, ledger-epoch rules and confirmed-opening records remain intact.
