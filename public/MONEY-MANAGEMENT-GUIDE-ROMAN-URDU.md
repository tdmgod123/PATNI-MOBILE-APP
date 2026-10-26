# PATNI MOBILE ZONE — Kaam karne ki guide

Existing project par approved Fresh Start ke liye [alag owner guide](SAME-PROJECT-FRESH-START-ROMAN-URDU.md) parhen. Koi naya Supabase project ya website zaroori nahi.

Yeh guide isi updated app ke controls ke mutabiq hai. Naye database features ke liye non-destructive update 012 chahiye. Production update owner ki alag approval ke baad hoga. Training aur automated test examples asli shop records nahi hain.

## 1. Roz ke chaar numbers

- Money In: jo paisa waqai mila, chahe Cash, Bank, Easypaisa ya JazzCash ho.
- Money Out: jo paisa waqai diya.
- Money to Collect / Lena Hai: jo abhi milna baqi hai.
- Money to Pay / Dena Hai: jo abhi dena baqi hai.

Sale revenue aur cash receipt alag hain. Rs. 30,000 ki sale aur Rs. 25,000 ki receipt par sale Rs. 30,000, Money In Rs. 25,000 aur Lena Hai Rs. 5,000 hai. Cash wallet sirf Cash method ki transactions rakhta hai; Money In / Out report doosre methods bhi rakhti hai. Apne accounts ke darmiyan transfer ko external receipt/payment mein count nahi kiya jata.

## 2. Box Pack Stock In

Dashboard par STOCK IN kholen. Fresh NEW MODEL mein brand, model, storage, purchase cost aur supplier blank honge. Brand/model likhen, 32 GB, 64 GB, 128 GB, 256 GB ya 512 GB chunen, actual purchase cost aur supplier likhen. Scanner se 15-digit Luhn-valid IMEI scan karen; Enter/Tab se save ki tasdeeq ka intezar karen. Manual Save handset bhi hai. Duplicate IMEI reject hota hai.

Box Pack stock receive karne se shop ka paisa deduct nahi hota. Supplier credit payable banta hai; payment Money Entry se baad mein karen. Is form mein Pay full nahi hai.

Agar owner ne apne paison se phone khareeda ho to Owner Funded / Paid by Owner chunen. Is se shop cash aur supplier debt dono duplicate nahi bante. Is phone ko shop cash se dobara pay na karen.

## 3. Repeat Model aur Used Stock

Pehla handset save hone ke baad REPEAT MODEL chunen. Pichla brand/model aur munasib details aa jayengi; agla IMEI alag scan karen. Storage aur purchase cost har phone ke mutabiq check karen. NEW MODEL se naya form blank khulta hai. Lookup brand/model batata hai; purane supplier/cost/storage ko naye form mein assume na karen.

USED STOCK IN mein condition, supplier/seller, actual cost aur storage likhen. Jo payment waqai ki ho sirf woh add karen; baqi ke liye supplier payable ka option chunen. Used form ka Pay full actual full payment ke liye hai. Owner Funded ka option yahan bhi shop cash se alag hai.

## 4. Full aur partial sale

SALE kholen, available/pending phone ka IMEI scan karen, sale amount aur customer likhen. Full payment waqai mili ho to Pay full; partial ho to Payment amount mein amount likh kar Add dabayen. Sirf input mein number likhne se payment save nahi hoti. Add dabana lazmi hai; unadded amount ho to Confirm sale ya mobile Next ab rukega. Added payment aur Money to Collect ka total check karen. Pending input aur payment method draft recovery mein bhi retain hote hain. Split payments ke liye alag accounts add kar sakte hain.

Rs. 30,000 ki sale par Cash Rs. 25,000 Add karen. Sale confirm karne par phone SOLD, sale Rs. 30,000, actual receipt Rs. 25,000 aur customer ka Rs. 5,000 outstanding hoga. Outstanding customer ka naam lazmi hai. Baqi paisa lene ke liye doosri sale na banayen.

## 5. Add Outstanding: aaj paisa nahi mila/diya

MONEY ENTRY → Direction → Add Outstanding chunen. Outstanding type mein Money to Collect (Lena Hai) ya Money to Pay (Dena Hai) chunen. Naam, amount, reason, due date aur optional notes bharen. Related IMEI optional hai.

Misal: Anees Bhai ka purana Rs. 1,500 udhar lena hai, lekin aaj aap ne unhein koi paisa nahi diya. Previous Udhar reason ke sath receivable save karen. Lena Hai Rs. 1,500 barhega; Money In aur Out dono Rs. 0 rahenge.

Supplier ko kal Rs. 5,000 dene hain to payable banayen. Shop cash tab tak kam nahi hoga jab tak actual payment na ho.

Naam likhne par maujooda balances ki table dekhen. Agar sale/purchase ka debt pehle se maujood ho to usi row ka Use existing balance chunen. Yeh aap ko usi debt ki payment par le jata hai. Wohi debt dobara Add Outstanding mein na banayen. Related IMEI par pehle se unpaid record ho to duplicate creation reject hoti hai. Alag genuine debt ko alag reason/notes se pehchan dein.

## 6. Customer recovery

Dashboard ka Money to collect ya MONEY ENTRY → Money In kholen. Reason Customer Payment, Loan Recovery ya munasib recovery chunen; person search karen. Existing unpaid record dropdown ya table checkbox se chunen. Amount, method aur business date/time bharen aur Save Money Entry karen.

Rs. 1,500 mein se Rs. 1,000 milen to Money In payment date par Rs. 1,000, baqi Rs. 500. Baqi Rs. 500 milne par phir wahi debt select karen. Status Settled ho jayega. Sale dobara count nahi hogi.

Loan Given/Advance Given asal diya hua paisa hai: is se Money Out aur recoverable balance dono bante hain. Loan Received asal mila hua loan hai: is se Money In aur payable banta hai. Sirf purane udhar ko record karna ho to Add Outstanding istemal karen.

## 7. Smart supplier payment

MONEY ENTRY → Money Out → Supplier Payment kholen. Supplier search karen. Table mein model, IMEI, date, original cost/amount, balance created, paid, remaining, due date aur status nazar aayega. Sold phone ka unpaid supplier debt bhi yahan rehta hai.

Ek ya kai rows tick karen. Pay Full selected balances ka total bharta hai. Partial Payment se apna actual amount likhen. Payment method, date/time aur notes check karke save karen.

Misal: do phones Rs. 15,000 aur Rs. 25,000 ke unpaid hain. Dono chun kar Rs. 30,000 dene par pehli selected list ki row ko Rs. 15,000 aur doosri ko Rs. 15,000 allocate hote hain; doosri ka Rs. 10,000 baqi hai. Allocation screen ki list ke order mein hoti hai. Khas phone ko pehle pay karna ho to sirf usi ko select karen, ya alag payments karen.

Ek payment ki ek unique transaction reference hoti hai. Multiple IMEIs ki allocations usi transaction mein atomic save hoti hain. Stock purchase ya expense dobara nahi banta. Remaining se zyada payment reject hoti hai. Save ko repeat karke nayi payment banane ke bajaye app ka pending-confirmation retry use karen.

## 8. Person account aur outstanding report

MONEY ENTRY mein naam type karen. Upar Money to Collect aur Money to Pay alag totals hain. Neeche original amount, paid/recovered, remaining, due date, model/IMEI aur status milte hain. Ek person customer aur supplier dono ho sakta hai; Rs. 5,000 lena aur Rs. 3,000 dena alag rahenge, automatic Rs. 2,000 net nahi banega.

Outstanding Report mein receivables/payables dekhen; All, RECEIVABLE, PAYABLE, OVERDUE aur SETTLED filters available hain. Pending, Partially Paid, Settled aur due date guzarne par Overdue status dikhaya jata hai. Daily Report mein bhi outstanding section hai. Receive / pay existing debt ko settle karta hai.

## 9. Stock/model/storage/IMEI correction

Stock Report ya Used Stock Report mein model folder aur individual handset kholen. Edit piece par permitted fields ke Change checkboxes tick karen, nayi brand/model/storage/cost/supplier values likhen, reason dein aur Save changes karen. Unticked fields preserve rehte hain. Available, pending aur sold phones ki supported details correct ho sakti hain.

Purchase cost original purchase date par correct hoti hai. Sold phone ka cost badle to uski original sale date par COGS/profit bhi correct hota hai. Misal: sale Rs. 30,000, cost ghalti se Rs. 15,000, sahi cost Rs. 17,000: gross profit Rs. 15,000 se Rs. 13,000 hoga; actual received payment nahi badlegi. Closed purchase/sale day pehle reason ke sath reopen karna hoga. Paid cost se neeche cost karne se pehle related payments correct karen.

IMEI ghalat ho to Edit piece mein Correct IMEI mein naya valid IMEI likhen. Ek phone ka IMEI doosre stock fields se alag operation mein save karen; doosre Change checkboxes untick rakhen. Reason lazmi hai. Existing duplicate IMEI reject hoga. Purchase/payment IDs aur amounts preserve rehte hain; structured IMEI references correct hoti hain aur pehle references administrator audit mein rehte hain. IMEI ki ghalti ko naya purchase bana kar fix na karen.

## 10. Sale aur received payment edit

Sale Report mein relevant row ka Edit kholen. Sale amount ya Correct actual payments ke Cash/Bank waghera fields correct karen. Reason likhen aur confirmation ke baad Save correction karen.

Misal: sale Rs. 30,000, receipt ghalti se Rs. 25,000 thi; asal Rs. 20,000. Sale amount Rs. 30,000 rakhen, Cash payment Rs. 20,000 karen. Money In original day Rs. 20,000 aur Lena Hai Rs. 10,000 ho jayega. Aaj fictional Rs. 5,000 outgoing nahi banta.

Baad ki genuine recoveries preserve hoti hain. Agar proposed correction ke baad unpaid amount pehle recovered amount se bhi kam ho, operation reject hoga. Related recoveries pehle inspect/correct karen. Linked payments ke bawajood person ya debt direction badalne par app safe validation rok sakti hai; payments ko review kiye baghair customer transfer na karen.

## 11. Supplier payment aur recovery edit

Money In / Money Out Report mein person filter se payment dhoonden. Edit kholen, Corrected amount/method/time/notes correct karen, reason dein aur Save correction karen.

Supplier payable Rs. 50,000 tha. Ghalti se Rs. 30,000 payment save hui; asal Rs. 20,000 thi. Corrected amount Rs. 20,000 karen: original-day Money Out Rs. 20,000 aur payable Rs. 30,000 banega. Multiple phones ki payment edit karne par amount unhi selected balances mein list order se dobara allocate hota hai. Kisi doosre phone ko allocation deni ho to mistaken allocation Delete se cancel karke sahi selected rows par payment record karen; genuine payment ka reference/notes preserve karen.

Expense, Pending, standalone outstanding aur doosri supported detailed report rows mein bhi Edit available hai. Due date outstanding edit mein correct ki ja sakti hai.

## 12. Delete aur linked records

Relevant report mein Delete dabayen. Dialog record ki date, actual payment, remaining outstanding, IMEI aur linked payments ka impact batata hai. Clear reason aur confirmation lazmi hain. Successful removal ke baad record normal reports/search mein nahi aata; financial/stock effect bhi cancel hota hai. Refresh ke baad bhi wapas nahi aata.

Misal: Rs. 50,000 Money Out do baar save hui. Sirf ghalat duplicate row Delete karen. Ek valid Rs. 50,000 row rahegi; total Rs. 100,000 se Rs. 50,000 hoga. Dono rows delete na karen. Linked debt ki extra settlement bhi reverse hoti hai.

Unsold mistaken stock delete ho sakta hai jab dependent sale/payment na ho; sirf us phone ka stock/payable cancel hota hai. Already sold/pending ya paid phone ko direct delete karna unsafe hai: pehle linked payments aur sale/handover inspect karen. Genuine payments silently delete nahi hotin. Outstanding par linked recoveries hon to debt delete block hota hai. Mistaken payments pehle correct/cancel karen; pending phone ke liye Restock ka existing action use karen. Shared stock correction ho to app dependency error ke mutabiq History review karen.

Database mein Delete physical erasure nahi: audited cancellation/undo aur linked replacement entries preserve rehti hain. Normal operational reports active corrected records dikhati hain; authorised owner/administrator sidebar ke Administrator audit history ya record ke History mein original, correction reason, correction timestamp aur payment references dekh sakta hai. App mein financial access authorised owners tak restricted hai; alag staff-role system add nahi kiya gaya.

## 13. Correction aur real refund

Ghalat entry: Edit/Delete se original business date correct karen. Aaj koi paisa nahi hila, is liye aaj nayi Money In/Out nahi honi chahiye.

Real full refund/returned payment: History mein original active transaction chunen, clear reversal reason likhen aur reversal use karen. Yeh current business date ki asal opposite movement hai. Supplier ko diye paisay waqai wapas milen to Money In; customer ki receipt waqai return karen to Money Out. Full transaction reversal related stock/debt effect bhi reverse karta hai; is liye sirf asal poora transaction cancel/refund hua ho to use karen. Partial commercial refund ko poori sale reversal ke taur par record na karen; uski accounting treatment owner se verify karen. Is update mein naya dedicated partial sales-return module nahi banaya gaya.

## 14. Purane din ki correction

Business timezone Asia/Karachi hai. Shop window 12:00 PM se agle din 1:00 AM tak hai; 12:30 AM pichle business day mein aata hai. 1:00 AM se noon tak date confirmation chahiye.

Edit/Delete original business date par lagti hai; correction ka occurred/recorded timestamp alag rehta hai. Kal ki Rs. 25,000 receipt ko Rs. 20,000 karne par kal ka daily aur us month ka total correct hoga; aaj nayi payment nahi banegi. Closed day ko Daily Report ke existing reopen process se reason ke sath kholen, correction karen, physical closing reconcile karke dobara close karen. Original date ko current date se replace na karen.

## 15. Reports, search, export aur print

- Dashboard: Today Sales, actual Money In/Out, outstanding, available/pending stock dekhen.
- Search: IMEI/model/storage se handset aur history dhoonden. Correct IMEI ke baad naya IMEI use karen.
- Daily Report: stock, used stock, purchases, expenses, balances aur sales ki chhe sections; neeche Cash cashbook aur reconciliation. Horizontal scroll se tamam columns dekhen.
- Stock Report: box-pack models/individual IMEIs aur available/current filter.
- Used Stock Report: used phones ki cost, storage aur status.
- Sale Report: sale amount, cost, gross profit, customer aur added payment methods.
- Pending Report: shopkeeper ke paas phone; Sold ya Restock se next action.
- Expense Report: expense amount, actual paid, remaining aur category.
- Money In / Money Out Report: do alag tables, actual methods, reference aur person search.
- Outstanding Report: lena/dena, due dates, settlements aur statuses.

Period mein Today, Yesterday, month ya date range chunen. Excel button se actual numeric XLSX download hota hai; Money report ki Incoming/Outgoing sheets alag hain. Daily Excel mein six sections aur cashbook hai. Print Report se browser print/PDF dialog khulta hai. Relevant reports ka existing PDF export bhi available rehta hai. Date filter ke baad totals aur transaction reference match karen.

## 16. Connection ya Save error

Success confirmation ka intezar karen. Timeout ka matlab server par save nahi hua, yeh zaroori nahi. App ka SAME transaction ID retry workflow use karen; manually duplicate entry na banayen. Local pending queue ledger nahi hai. Corrections ke liye internet aur owner access chahiye. Database update missing, closed day, duplicate IMEI aur overpayment errors ko pehle resolve karen. Production par testing entries na dalen.
