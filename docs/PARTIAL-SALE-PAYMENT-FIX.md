# Partial sale receipt omitted from saved sale

A reported USED sale had cost PKR 20,000 and selling price PKR 22,000. The owner-provided read-only SQL result confirmed `payments: []`, no movement rows, zero recorded money, and an unpaid obligation of PKR 22,000. This was a missing saved receipt, rather than a dashboard subtracting PKR 17,000 incorrectly. The affected sale was not present in the previously supplied backup; verification used the owner's SQL result, not a direct authenticated production query.

## Reproduced cause

The payment input (`payAmount`, `payAccount`) was separate from committed form payment lines (`form.payments`). The Add control populated those lines, but desktop Confirm sale, Enter, and mobile Next could proceed while a typed payment remained unadded. The sale request then contained an empty payment array. Backend accounting correctly treated that payload as a full-credit sale. Pending input/account were also absent from the persisted draft, so refresh could silently lose them.

A pre-fix local browser reproduction typed Bank 17,000, omitted Add and confirmed a 22,000 sale. The disposable SQL database saved zero payment movements and 22,000 outstanding, matching the reported symptom.

## Resulting behavior

- Desktop Confirm sale/Enter and mobile payment-step Next block when the payment input has not been added. The user must click Add or clear the input for an intentional full-credit sale.
- Pending amount and selected account survive draft recovery; a recovered sale retains its selling price.
- Add uses cent arithmetic, merges a payment method into one line and rejects invalid amounts/overpayment. Pay full clears stale pending input.
- The sale shows added receipt and remaining receivable; changing payment details invalidates the previous sale confirmation.
- The existing transactional sale API receives only explicitly added payments. No new migration or accounting API is required.

## Regression verification

The tests cover Cash and Bank for cost 20,000 / sale 22,000 / receipt 17,000 / remaining 5,000 / gross profit 2,000; split methods; an intentional credit sale; full payment; pending-input and draft recovery; mobile Next; repeated submission; correcting an existing full-credit mistake; and preserving later linked recoveries and their dates while editing the initial receipt.

Commands: `npm test`, `npm run test:browser:money`, `npm run build`.

## Existing transaction approval boundary

No production transaction was edited, no additional sale/payment was posted, and no production deployment was performed. The current affected sale remains unchanged until separately approved.

After approval and confirmation of whether the actual 17,000 was Cash or Bank, use the EXISTING sale's Edit action. Keep sale amount 22,000, enter 17,000 in the correct actual-payment account and zero in accounts that were not paid, retain the original business date, and provide an omission-correction reason. Review linked receipts before saving; a closed day requires authorised reopening. The existing atomic amendment preserves audit history and one active sale, updates its linked debt and restates the original day's receipt. Do not create another sale or post a separate recovery to disguise a missing original receipt. Verify one active sale, one effective initial receipt, 5,000 remaining and 2,000 profit afterward; retain any genuine later recoveries.
