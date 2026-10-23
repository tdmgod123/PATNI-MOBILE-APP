# PATNI MOBILE ZONE — available stock, closing and supplier advances

Prepared for the owner's GitHub/Netlify deployment. No live business records have been changed by preparing this update. Keep your existing stock, payments and reports. This is NOT a fresh-start/reset update.

## Available used stock

Used Stock Report now opens **AVAILABLE USED STOCK** model folders, like the box-pack Stock Report: Brand → Model → Storage → individual IMEIs. Only AVAILABLE used handsets and their actual acquisition costs count in this view. The dashboard Available stock card also pairs its available unit count with available stock cost; pending phones remain owned inventory in the accounting ledger. Sold phones stay in Sale Report; pending phones stay in Pending Report. Restock brings the same handset back without a new purchase.

**ACQUISITION HISTORY** deliberately retains every used phone acquired during the selected period, including sold/pending history. Daily Report also retains its period-acquisition worksheet. Nothing is deleted merely to hide sold stock. The current-stock view uses the selected reporting cutoff; changing it to a past date reconstructs that date's availability. Opening a stock report resets to today's cutoff so an old date filter does not make sold phones appear currently available.

For example, if 31 phones were available BEFORE three sales and one new pending handover, availability becomes 27; the remaining value depends on those exact four purchase costs. We have not guessed the value of your real remaining inventory.

Sale Report remains a sales history, so sold IMEIs belong there. In Cashbook, **Movement qty** is a transaction quantity; its sum is not a live inventory total and no longer appears as a misleading stock-like grand total. Cashbook retains purchase payments, sale receipts, advances, refunds and audit corrections.

## Physical cash reconciliation / Save daily closing

1. Open Daily Report for ONE business date. Asia/Karachi business session normally runs from noon until 00:59 the next calendar day; the cutoff is 01:00.
2. Resolve unknown saves and sync EVERY device queue first. Confirmed transactions only are included in closing.
3. Expected closing cash = prior/opening cash + actual Cash received − actual Cash paid. Bank, Easypaisa and JazzCash are separate accounts.
4. Count the real physical drawer cash and enter **Actual physical cash**. This field is optional; blank means not counted, not a counted zero. A genuine zero count is entered as 0.
5. The difference = counted cash − expected cash. Save daily closing records this count, difference and dated report. It creates no sale, expense, cash payment or automatic wallet correction. Investigate differences instead of forcing them to zero.
6. Closing protects that day's entries. Reopen with a reason if an authorized correction is necessary, then close again. Audit history remains. Re-running a closing does not duplicate financial transactions.

The banner means recorded business days have no saved closing. Without a configured scheduler, review/save these days manually. The Chromebook being switched off does not itself run a server job. Netlify static hosting also does not automatically schedule the closing script.

Optional automation: use `CLOSING-WORKFLOW.yml.txt` supplied with this update. In YOUR private GitHub repository add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` as Actions secrets, not public frontend variables. Save the workflow as `.github/workflows/closing.yml`, run it manually and verify its actual output/reports. It schedules around 01:05 Asia/Karachi, with possible scheduler delays. Do not enable it alongside another existing closing schedule without reviewing both. The full closing+Drive example already includes closing.

Automatic closing can calculate/save expected reports from committed records. It cannot physically count your cash. An already closed day needs an audited reopening to change its count or admit a late offline transaction. Unsynced offline entries are not in the cloud and may need that review if the scheduler closed their business date.

## Pay a supplier today, receive a phone tomorrow

This needs the new supplier-advance database update (010) and current frontend.

TODAY:
- Cashbook → Money movement → Movement type **Supplier advance — paid before stock arrives**.
- Enter supplier name, reason/order description and actual amount paid (e.g. Rs.100,000).
- Choose the real Cash/Bank account, use Pay full or add the actual payment, and save once.
- Result: Cash/Bank Out once + supplier advance receivable. No handset, sale or operating expense is created yet.

WHEN THE PHONE ACTUALLY ARRIVES:
- Use Stock In for box pack or Used Stock In for used. Scan the actual unique IMEI and enter actual cost.
- Select **Apply earlier supplier advance**, choose that supplier's recorded advance and confirm **Advance applied**.
- The supplier is locked to the advance party. For Rs.100,000 cost fully covered by Rs.100,000 earlier advance, leave NEW payment empty. Pay full is disabled because no new amount remains to pay.
- If cost is larger, apply the available advance and record only genuinely NEW money paid. Any remaining supplier payable is created correctly.
- If cost is smaller, apply only the cost; the unused advance remains receivable/refundable. Do not consume more advance than the purchase cost.
- The stock receipt creates inventory/purchase history, consumes the linked advance and creates no second Cash Out for that advance.

Purchase Report separates actual purchase payments, earlier advance applied, total paid/covered and outstanding payable. The earlier advance's original cash movement remains on its actual date. Balance Report includes allocations as reduction of the supplier advance, without pretending it was cash recovered.

For multiple incoming handsets, select/confirm the advance separately for each receipt; after a saved phone the advance selector clears to prevent accidental reuse. An advance saved only in an offline queue must sync before it can be selected for receiving stock. Offline stock allocations against a last-confirmed advance are reserved locally and revalidated by the server.

Price corrections still work, subject to all amounts already covered. A linked supplier cannot be silently changed to a different party. Removing a receipt restores its advance availability, not a cash refund; an actual supplier refund must be recorded separately. Related payments/sales/edits must be corrected in dependency order. All operations retain audit history and idempotent IDs.

## Negative cash in your photo

The displayed Rs.1,268,000 received minus Rs.1,466,500 paid equals Rs.-198,500 before any opening cash. That arithmetic alone does not establish which business entry is missing/wrong. Verify actual opening funds, account selections, payments and corrections. A cash drawer cannot physically contain negative notes; the ledger may be missing funding or using the wrong account. This update does not invent an opening balance or change your live ledger to hide the difference.

## IMEICheck key

Supabase → Edge Functions → Secrets → add **IMEI_API_KEY**, with the value kept private. `APP_ORIGIN` is `https://patni-mobile.netlify.app`. Do not put secrets in chat, source code, SQL, GitHub or Netlify `VITE_` settings.

The current shipped adapter supports HiCellTek and imei.info; IMEICheck needs its own exact official API contract. The owner reports receiving caching permission, but exact provider URL/docs and a successful live credential test are still pending. Keep `IMEI_PROVIDER=disabled` until that adapter is installed. No key validity, live quota, supported model result or activation is claimed. Manual model entry / Repeat Model remain available.
