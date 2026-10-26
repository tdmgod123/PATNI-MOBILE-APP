# Wohi website, wohi Supabase project — fresh stock aur zero accounts

Naya Supabase project, database resource, GitHub repository ya Netlify website nahi banani. Existing project `hugcsgdzcudtarncassh` aur existing website hi rahegi. Neeche sirf owner/admin ke required actions hain. Kisi reset ki final approval abhi nahi di gayi.

## Abhi kya maloom hai

Aapke bheje result mein migration 011 ka marker true aur migration 012 ka marker false hai. Poora live schema/readiness abhi independently verify nahi hua. Workspace ka Supabase request proxy 403 se blocked hai aur owner/admin session configured nahi. Local tests ko live verification nahi kaha jayega.

## 1. Pehle existing records ki read-only jaanch

Existing Supabase project ka SQL Editor kholen. Repository ki `supabase/inspect-existing-project.sql` poori file run karen. Yeh sirf SELECT/read-only checks karti hai; stock, payment ya database settings change nahi karti.

Iske results se installed schema, row counts, foreign keys, RLS, triggers aur active posting functions check honge. Keys/passwords share na karen. Agar separate suppliers/customers tables hon to reset unhein review kiye baghair proceed nahi karega.

## 2. Migration se pehle backup

Existing app → Backup & Restore → Export all data se JSON download karen. File private rakhen; ismein business/customer information hoti hai.

Backup ko technical verification ke liye provide kar sakte hain, ya existing Codespace mein is command se check karwayen:

`node scripts/verify-existing-backup.mjs PRIVATE-APP-BACKUP.json PRIVATE-RECEIPT.json`

Yeh temporary memory mein replay karta hai, koi naya Supabase project nahi banata aur existing database ko touch nahi karta. Receipt ke stock, cash, sale aur outstanding numbers live reports se match karne hain. Sirf download complete hona verified backup nahi hai.

## 3. Sirf missing compatible migration

Schema aur backup verify hone ke baad migration ke liye alag approval dein. Agar 001–011 correctly installed hon to sirf `012_outstanding_corrections.sql` apply hogi. 001 se dobara start ya database reset nahi karna.

Update ke baad existing counts aur balances dobara compare honge. Yeh migration old stock/sales/payments clear nahi karti.

## 4. Updated app ko isi project par review/test karna

Existing Netlify PR preview bhi ab isi Supabase configuration ko use karega. Default READ_ONLY mode mein owner login aur reports inspect ho sakte hain; payment, stock, correction, restore/settings writes disabled hain.

Complete saved workflows test karne se pehle backup/migration checks aur test-write approval chahiye. Uske baad existing Netlify project ke Deploy Preview context mein `PATNI_PREVIEW_MODE=APPROVED_TESTING` set karke preview rebuild karwayen. Existing public `VITE_SUPABASE_URL` aur `VITE_SUPABASE_ANON_KEY` hi use honge; nayi staging settings ki zaroorat nahi.

Test window mein normal shop entries pause karen. Fictional entries ko clear notes dein. Test stock, sale, Rs. 30,000/25,000 partial payment, supplier multi-IMEI allocation, recoveries aur Edit/Delete check karen. Yeh saved tests isi existing project mein real rows honge; final approved reset mein clear honge. Is setting se reset ya production release ki approval nahi milti.

## 5. Testing ke baad Fresh Start ka naya backup

Sab devices par pending queues review/sync karen; kaam pause karen aur app tabs close karen. Scheduled closing jobs bhi maintenance window mein pause karwayen.

Admin approved helper installer lagayega. Yeh installation reset execute nahi karti. Phir ek naya unique Plan ID bana kar Fresh Start prepare hoga. Preparation tamam target rows ki private copy banati hai; abhi koi stock ya amount delete nahi hota.

Private archive export/download karen aur restore verification chalwayen:

`node scripts/verify-fresh-start-backup.mjs PRIVATE-ARCHIVE.json PRIVATE-RECEIPT.json`

SHA-256 checksum, exact restored rows aur foreign keys verify honge. Receipt same plan ke sath record hogi. Backup ke baad koi nayi transaction aaye to plan stale ho jayega aur naya verified backup chahiye hoga.

## 6. Final confirmation se pehle kya dikhaya jayega

Aapko actual Plan ID, backup checksum, restore result aur har target table ke record counts dikhaye jayenge. Phir aapse is plan ke liye alag final confirmation li jayegi.

Approval ke baad active business ledger se yeh clear hoga:

- Purana box-pack/used stock, IMEIs, pending phones aur purchases.
- Sales aur customer/supplier ki active business references.
- Money to Collect, Money to Pay, recoveries aur supplier allocations.
- Money In, Money Out, expenses, cash/wallet movements aur accounting journal.
- Fictional tests, deleted/corrected entries ki purani operational history.
- Purane business closings aur opening balances.

Purani history ki copy private backup mein rahegi; naye normal reports mein nahi aayegi. Repository ke schema mein suppliers/customers alag master tables nahi, business rows se derive hote hain. Live mein koi extra table, bahar ki cascading foreign key ya business trigger nikla to reset pehle review ke liye ruk jayega.

## 7. Kya preserve hoga

Wohi website URL, repository aur Supabase project; application aur tables; SQL functions/migrations; RLS; auth users, authorised owner emails/login; shop settings; integrations; TAC/model mappings; provider quota/lookup history; private backup archive aur backup-job logs.

Fresh ledger ki opening cash, accounts, stock, lena aur dena sab zero honge. Ek zero-opening record aur ek naya maintenance audit record rahega; inka amount zero hai. Schema ya identity sequences reset nahi honge. Existing trading lock ko bypass karke shop forcibly unlock nahi hogi.

## 8. Reset ke baad zero verify karna

Dashboard aur normal reports par stock, pending, sales, Money In/Out, receivables, payables, expenses aur wallet balances zero verify karen. Har device online reconnect/reload karen.

Purane drafts aur saved Repeat Model cache clear honge. Purani outbox requests active queue se retire hokar private device history mein rahengi; woh naye ledger mein post nahi hongi. Owner login session preserve rahega. Offline device ko reconnect kiye baghair fresh data par kaam shuru na karen.

Uske baad naya STOCK IN form khol kar apna naya maal enter karna shuru karen. Actual opening cash dena ho to authorised opening/capital workflow use karen; purane cash ko automatically carry forward nahi kiya jayega.

## 9. Agar backup restore chahiye ho

Isi Supabase project mein restore ka approved procedure tayyar hai. Restore ke liye alag confirmation chahiye. Agar fresh start ke baad abhi koi new entry nahi hui to archive se old stock/payments/accounts restore kiye ja sakte hain; owner/settings/integrations preserve rehte hain.

Nayi genuine entries aa chuki hon to automatic restore block hota hai. Unhein delete karke gate bypass na karen; administrator pehle reconcile karega. Restore ke baad bhi devices ko reconnect karna hoga. Archive delete nahi hota.

## 10. Merge aur production release

Live database checks, approved migration aur testing ke baad hi merge/release approval dein. Existing repository aur existing Netlify project hi rahenge. `main` mein merge se automatic production deploy ho sakta hai, is liye dono ki approval ek clear release decision mein honi chahiye.

Purane downloaded `fresh-start-all` ya `final-fresh-start` scripts na chalayein. Updated repository ke versions sirf guards install karte hain; pehle wali dated approval ab valid reset approval nahi hai.
