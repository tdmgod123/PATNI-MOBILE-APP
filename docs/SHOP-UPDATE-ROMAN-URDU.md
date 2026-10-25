# PATNI MOBILE ZONE — Shop update guide

## Dashboard

Purana dashboard, Search, stock, sales, Gross Profit aur Pending ka flow barqarar hai. Cash in Hand ki jagah Money In Today aur Money Out Today hain. In par click karne se aaj ki filtered details khulti hain. Cash, Bank, Easypaisa, JazzCash aur Other sab payment methods shamil hain. Amounts alag positive dikhte hain; In se Out minus nahi hota. Opening balances, internal transfers aur owner ki personal stock funding in totals mein shamil nahi.

## Box Pack Stock In

1. Stock In kholein. New Model form blank milega.
2. IMEI ka 15-digit barcode scan karein. New Model mein Lookup sirf brand/model identify karta hai; provider unavailable ho to manually likhein.
3. Storage dropdown se 32, 64, 128, 256 ya 512 GB select karein. Cost aur supplier likhein.
4. Supplier ne udhaar diya hai to Owner Funded select na karein. Save se stock aur supplier payable banega; shop cash nahi katega.
5. Agar owner ne apni personal raqam se supplier ko poori payment kar di hai to Owner Funded / Paid by Owner select karein. Funding alag track hogi; shop cash aur supplier debt nahi banega. Yeh checkbox partial owner funding ke liye nahi.
6. Purana paid supplier advance available ho to usi supplier ka advance select karein. Yeh dobara payment nahi karega. Owner Funded aur supplier advance ek saath nahi lagte.
7. Save ki confirmation ka intezar karein. New Model successful save ke baad blank ho jayega.

## Repeat Model aur scanning

Pehla phone save karne ke baad REPEAT MODEL select karein. Brand, model, storage aur cost last saved model se milenge. Naya IMEI har phone ke liye alag scan karein; Enter ya Tab se repeat scan save hota hai. Cost/storage badal sakte hain. Supplier/payment ko har batch mein review karein. Busy ya failed scan ko saved na samjhein. NEW MODEL par click karke naye phone ke details blank se bhar sakte hain. Unsaved recovery draft ko sirf Resume Entry se dobara kholein.

## Used Stock In

Used Stock In mein bhi New form blank aur Repeat Model available hai. Pay Full barqarar hai: sirf woh payment record karein jo shop ke selected account se waqai hui. Owner ne personally pay kiya ho to Owner Funded select karein; phir shop payment na add karein. Storage aur IMEI ke rules Box Pack jaise hain.

## Sale aur Pending

Sale mein available ya pending phone ka IMEI scan karein, sale price aur customer fill karein. Full received payment ke liye Pay Full; partial received payment ke liye sirf received amount add karein. Baqi raqam customer receivable rahegi. Sale confirmation check karke Save karein. Pehle se saved sale ko dobara enter karke recovery record na karein; Money Entry mein Customer Payment use karein.

Pending mein shopkeeper ka naam dekar phone hand over karein. Pending handover sale ya receipt nahi hai. Phone bikne par Sold aur wapas aane par Restock ka existing button use karein.

## Money Entry

1. MONEY ENTRY kholein aur Money In ya Money Out select karein.
2. Reason select karein, person/supplier ka naam aur actual amount likhein.
3. Cash, Bank ya doosra sahi payment method choose karein.
4. Loan Recovery, Advance Recovery, Customer Payment, Supplier Payment aur Loan Repayment mein matching Outstanding Record zaroor select karein. Har entry ek outstanding record settle karti hai; multiple invoices ke liye alag linked entries karein.
5. Supplier ko stock aane se pehle payment deni ho to Supplier Advance use karein; stock receipt mein usi advance ko apply karein.
6. Advance Given / Loan Given receivable banata hai. Advance Received / Loan Received payable banata hai. Recovery usi purane balance ko kam karti hai.
7. Other Payment / Other Receipt non-trading money movement hai; ise routine expense, sale, supplier settlement ya loan recovery ki jagah use na karein. Shop expense hamesha EXPENSE screen se enter karein.
8. Date/time automatic hai. Zaroorat par business date/time badlein aur date confirmation dein. Save sirf ek baar karein; saved ya waiting-to-sync status dekhein.

## Edit aur Delete

Money Report mein row ke Edit/Delete buttons use karein. Edit mein saved data khulta hai. Money Entry ki amount badalne par uski single payment amount bhi saath badalti hai; payment method aur notes bhi correct kar sakte hain. Sale/expense ke existing correction form mein total aur actual split payments dono review karein. Correction reason likhein aur confirm karein.

Stock/Used report mein model folder khol kar Edit piece se permitted details correct karein. IMEI identity overwrite nahi hoti. Wrong IMEI ke liye safe cancellation ke baad correct phone enter karein; previously used IMEI backend ki uniqueness history mein rehta hai aur dobara reuse nahi hota.

Delete par confirmation aur reason zaroori hai. Entry normal stock/search/operational reports se hat jati hai aur refresh par wapas nahi aati. Database audit/history permanently erase nahi hoti. Single-phone edits ko stock deletion ke waqt safely unwind kiya jata hai. Shared/batch edit, settled payment, sold ya pending phone ho to pehle related History/correction resolve karein; doosre phones ya payments silently change nahi honge. Aik hi din ki edit report mein corrected total dikhati hai. Agle din edit karne par correction day mein sirf net wallet farq aata hai, poori payment dobara nahi. Purani date ka filter us waqt ka record dikhata hai. Correction/delete ko actual physical refund ki jagah na use karein. Financial accounting history aur daily reconciliation mein correction effects retained rehte hain.

## Reports aur business day

Money In / Money Out Report mein totals aur transaction counts upar hain; detailed tables neeche hain. Desktop ki wide screen par side-by-side, mobile par stacked tables hain jinhein horizontally scroll kar sakte hain. Today, Yesterday, This month ya Custom range choose karein. Person search aur In/Out filter se detail check karein.

Business timezone Asia/Karachi hai. Shop session 12 PM se aglay din 1 AM tak hai: midnight se 12:59 AM tak entry pichlay business day ki hoti hai. 1 AM se noon closed period hai; backdated/closed-hours entry ko explicitly confirm karein. Closed saved day ko correct karne se pehle reason ke saath reopen karna zaroori hai.

Excel button se Money In aur Money Out ke separate worksheets download honge. Print Report current filters ke mutabiq print karega. Daily Report ka existing six-section worksheet aur cash reconciliation barqarar hai. Opening balance input normal menu mein nahi; purane opening records ledger mein retained hain. Naye uninitialized database par owner ka one-time startup ab bhi zaroori hai; existing ledger ko zero/reset na karein.

## Aam ghaltiyon se bachein

- Stock ki cost ko sale ya automatic cash payment na samjhein.
- Partial payment mein sirf received/paid amount likhein.
- Supplier Payment aur recovery ko original outstanding record se link karein.
- Owner Funded select karke shop cash payment dobara na likhein.
- Network fail par nayi duplicate entry na banayein; same pending request retry karein.
- Waiting to sync ko cloud-confirmed record na samjhein.
- Real reset/maintenance SQL routine shop use mein kabhi na chalayein.

## Safe deployment

1. Current private business backup export karein aur Supabase/native database backup bhi rakhein. Backup ko public/ ya dist/ mein upload na karein.
2. Separate staging project par current migrations 001–010 verify karein. Phir **supabase/migrations/011_money_entry.sql** ya identical **public/database-setup/011_money_entry.sql.txt** apply karein. Yeh non-destructive update hai; reset nahi karta. Purane reset/fresh-start SQL ka is update se koi talluq nahi.
3. Owner login, existing balances aur representative real-like fixtures staging par verify karein. Naya frontend migration 011 ke baad deploy karein. Old combined-update SQL ko 011 ke baad reapply na karein, warna posting handler purane version par ja sakta hai.
4. `npm ci`, `npm test`, `npm run build` chalayein. Production build mein sirf public Supabase URL/public anon key rahe; service-role/provider secrets frontend mein na rakhein.
5. Netlify par production `dist/` deploy karein. Training build deploy na karein. PWA refresh/update karein aur owner account se verify karein.
6. Live email, paid IMEI provider aur external backup jobs ko alag authorized checks se verify karein; local tests un services ki availability prove nahi karte.

Is coding task ne live Supabase migration apply ya Netlify publish nahi kiya. Exact automated results implementation summary mein diye gaye hain.
