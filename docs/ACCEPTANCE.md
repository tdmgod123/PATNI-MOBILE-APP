# Production launch upgrade

The previous sample deployment has been replaced by a setup-required production gate. See [GO-LIVE.md](../public/GO-LIVE.md) and [LAUNCH-STATUS.md](LAUNCH-STATUS.md) for current commissioning status. The original checks below remain historical implementation evidence, not live-service certification.

# Acceptance and commissioning

## Verified in this workspace

`npm test` runs 28 passing assertions/subtests against PostgreSQL (PGlite), the sample engine, report builders and actual generated files. `tests/browser.py` passes in Chromium against the application: ten repeat scans, storage changes, duplicate rejection, an actual sample sale, every action screen, all nine reports, downloaded XLSX/PDF files, 390px mobile layout, manual backup/restore, and an offline app-shell reload. Production build succeeds.

The bulk fixture contains **514 handsets** and the selected stock report exposes **511 rows**, with all rows included in Excel. It is tested without a 10/20-record cap. UI tables paginate 50 records, with all records accessible and unpaginated exports. Timing evidence is in `artifacts/test-results.json`; it measures this local environment only, not cloud/network performance.

The supplied accounting day is independently reproduced in the SQL database and sample engine:

| Measure | PKR |
|---|---:|
| Sales | 200,000 |
| IMEI-linked sold cost | 173,000 |
| Gross profit | 27,000 |
| Operating expenses | 30,500 |
| Net operating result | -3,500 |
| Cash in | 200,000 |
| Cash out | 100,500 |
| Closing cash | 99,500 |
| Saim receivable | 50,000 |
| New used S7 inventory asset | 20,000 |

## Requested acceptance scenarios

| # | Scenario | Evidence / status |
|---|---|---|
| 1 | Add ten handsets in Repeat Model | SQL and browser pass |
| 2 | Ten unique IMEIs | SQL unique constraint and count pass |
| 3 | Separate 64GB / 128GB listings | Seven/three variant grouping and browser search pass |
| 4 | Duplicate rejection | SQL rollback and scanner duplicate counter pass |
| 5 | Two box-pack sales | SQL pass |
| 6 | One used sale | SQL pass |
| 7 | Correct stock reduction | SQL status/count assertions pass |
| 8 | Separate sale reports | SQL report-category assertions pass |
| 9 | Automatic sales receipts | Linked payment and sample cashbook assertions pass |
| 10 | Used cost versus actual payment | Partial purchase/payment/payable assertions pass |
| 11 | Saim advance 50,000 | SQL pass |
| 12 | Automatic Saim balance | SQL and required-day fixture pass |
| 13 | Rent, chai, generator | SQL pass; expenses 30,500 |
| 14 | No duplicate posting | Matching retry returns original; changed payload rejected; per-event journal balances |
| 15 | Pending then restock | SQL pass, no second acquisition |
| 16 | Pending then sale | SQL pass |
| 17 | Partial credit and recovery | Split Cash/JazzCash sale and Bank recovery pass; overpayment rejected |
| 18 | Midnight and closing | 00:59/01:00 mapping, closed-period confirmation, idempotent closing and audit reopen pass |
| 19 | Month-end totals | September/October cutoff assertions pass |
| 20 | Historical dates | Historical available/sold reconstruction pass |
| 21 | Detailed Excel | Workbook content, frozen header, combined daily sheet, 500+ rows, browser download pass |
| 22 | PDF | Genuine PDF signature and browser download pass |
| 23 | Refresh retains cloud data | Server persistence architecture implemented; real Supabase/browser check pending configuration. Sample mode intentionally resets. |
| 24 | Close/reopen Chrome | Real authenticated session check pending configuration |
| 25 | Another device sync | Real Google/Supabase check pending configuration |
| 26 | Disconnect behavior | Browser offline notice verified; real pre/post-commit network ambiguity check pending configuration. Durable retry code retains the same UUID. |
| 27 | Backup restoration | SQL full replay matches totals; overwrite refused; corrupt backup fully rolls back. Drive-delivered real file drill pending. |
| 28 | 500 handset/report performance | 514 handset fixture, 511 period report rows, full Excel export pass |

Additional checks reject NaN/Infinity, ignored opening-balance payments, second sale of one IMEI, duplicate account postings and unbalanced journals. Competing sale requests commit exactly once in the SQL engine. Owner authorization rejects a non-owner UUID; direct authenticated table writes/private-helper execution are denied. Provider-budget reservations and cache bypass are also tested without paid API calls. The auth schema is stubbed for these local tests; real Google token issuance and Supabase RLS integration still require the live checks below.

## Required before production use

Do not mark this delivery commissioned until an operator records successful results for all of these:

- Configure the real owner email, Supabase project and Google OAuth; verify correct and incorrect Google accounts.
- Confirm cloud save with a test handset, refresh and close/reopen Chrome, then check the same record on a second real device.
- With two signed-in browser sessions, race a sale of one test IMEI; verify one permanent sale and one rejected request.
- Drop the connection before sending and after sending a transaction. Check the unconfirmed-recovery bar, unchanged request ID, and exactly one server event/payment after retry.
- Scan physical barcodes with the actual USB scanner using Enter and Tab; verify focus and error recovery. Keyboard automation is not a hardware test.
- Configure IMEI.info, make an authorized provider check, confirm the stored TAC mapping, then disable the provider and verify cache/manual/Repeat Model behavior. No paid request was made in this workspace.
- Trigger the deployed scheduler with the Chromebook off, inspect closing rows and a real dated Drive backup file, then restore that file to an empty staging project.
- Reconcile staging inventory, each wallet, obligations and P&L to the source. Retain recovery evidence and an off-site native database backup.
- Open all generated reports with the owner's actual Excel-compatible viewer and PDF viewer and confirm print/readability.
- Review the explicit limits in README.md (full reversals, fixed business hours, no offline queue, no accessory sale workflow, and server-side pagination for future large ledgers).

No cloud credentials or business owner email were supplied in this session. Scheduled delivery, real cross-device persistence, paid model identification, and live cloud recovery are therefore **implemented but not operationally verified**. The published sample must not be used as the permanent business ledger.
