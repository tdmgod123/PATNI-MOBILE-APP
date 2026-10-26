> Current instruction: isi Supabase project aur website ko use karna hai. Is purani handover note se pehle [current same-project guide](../public/SAME-PROJECT-FRESH-START-ROMAN-URDU.md) aur [release checklist](MONEY-DEPLOYMENT.md) follow karen. Purani reset approval ya old reset scripts ko current authorisation na samjhen.

# Final GitHub aur Netlify delivery

## Kya complete hai

Existing app mein approved shop changes implemented hain. Money cards/report, supplier credit, personal owner funding, blank New Model forms, Repeat Model, storage dropdown, linked recoveries/payments aur audited Edit/Delete available hain. Source code Codex ke `/workspace/PATNI-MOBILE-APP` mein hai. Delivery branch **codex/shop-money-update** hai. Exact pushed commit aur remote verification chat ke final delivery report mein milegi.

GitHub repository: https://github.com/tdmgod123/PATNI-MOBILE-APP

Review comparison: https://github.com/tdmgod123/PATNI-MOBILE-APP/compare/main...codex/shop-money-update

GitHub Codespace ka `/workspaces/PATNI-MOBILE-APP` alag checkout hai. GitHub branch push ke baad wahan `git fetch origin` se changes mil sakti hain; Codex ke local files apne aap Codespace mein nahi aati. Ab individual files manually copy karne ki zaroorat nahi. Existing Codespace changes ko discard ya force-push na karein.

**Production `main` aur live database is delivery se change nahi kiye gaye.** Review branch ko main mein merge/push karna Netlify production deploy trigger kar sakta hai. Is liye final owner confirmation se pehle merge nahi karna.

## 1. GitHub par reviewed code dekhein

1. Upar repository link kholein aur apne existing account se sign in karein.
2. Branch dropdown mein `codex/shop-money-update` select karein.
3. `src/MoneyEntry.jsx`, `src/money.js`, migration `011_money_entry.sql` aur guides verify karein.
4. Compare link par **Create pull request** dikh sakta hai. PR create/review karna production publish nahi; **Merge pull request** ko final production approval tak na dabayein.
5. Agar branch nazar na aaye to chat ke final GitHub push result ko dekhein. Cloud Environment ka Publish button GitHub push ya Netlify deploy nahi hota.

## 2. Aapke kiye huay Supabase update ko verify karein

Aapne backup aur SQL update complete report kiye hain. Sirf is wajah se migration dobara chalane ki zaroorat nahi. Agent ke paas live database administrator access nahi, is liye remote state independently verify nahi hui.

1. https://supabase.com/dashboard kholein.
2. **Wohi existing shop project** select karein jo current website use karti hai. Naya project create na karein.
3. **SQL Editor → New query** kholein.
4. GitHub branch mein `supabase/verify-money-entry.sql` kholein, Raw se poora text copy karein aur SQL Editor mein paste karke **Run** karein. Yeh read-only checks hain; data change nahi karte.
5. Pehle result ke teen flags aur doosre result ka `migration_011_is_active` **true** hona chahiye. Agle result mein seven tables ke `rls_enabled` **true** hon. `_post`/`_post_v10` anon aur authenticated callers ke liye false; `post_event` sirf authenticated ke liye true hona chahiye.
6. False/error aaye to migration, reset ya table recreation apni taraf se na karein. Result/error text share karein, credentials ya private customer records nahi.
7. Backup download ko apni private device/storage mein rakhein aur confirm karein ke file empty nahi. App JSON export aur Supabase database backup alag recovery layers hain. Supabase/native backup availability plan ke mutabiq verify karein. Business backup GitHub/public Netlify folder mein upload na karein.

`011` ko staging mein 001–010 ke baad test kiya gaya hai. Live migration change ke liye alag approval chahiye. Purana combined updater ya fresh-start/reset SQL **011 ke baad na chalayein**.

## 3. Netlify ki existing connection check karein

1. https://app.netlify.com kholein aur apna **existing shop project/site** select karein.
2. **Project configuration → Build & deploy → Continuous deployment** mein linked GitHub repository check karein: `tdmgod123/PATNI-MOBILE-APP`.
3. Intended production branch **main** verify karein. Agar koi aur branch production ke liye configured hai to pehle uska naam batayein.
4. Build command **npm run build**, Publish directory **dist**, aur Node **24** hona chahiye. Yeh values existing `netlify.toml` mein configured hain. Root/base directory repository root hai, jab tak Netlify project kisi custom monorepo layout par configured na ho.
5. **Environment variables** mein `VITE_SUPABASE_URL` aur `VITE_SUPABASE_ANON_KEY` public frontend values existing Supabase project ki hon. Repository mein public production config already present hai; Netlify overrides different project par point na kar rahe hon. `VITE_` mein service-role, database password ya IMEI provider secret kabhi na rakhein.
6. Project ka dashboard URL aur actual website URL chat mein bhej sakte hain. Password/token/secret key na bhejein. Agent ke paas is waqt direct Netlify admin connection nahi; automatic GitHub integration aur live deploy result abhi unverified hain.

## 4. Final approval ke baad publish

1. Database verification aur backup availability confirm karein.
2. Reviewed branch ko production `main` mein merge/push karne ki final approval dein. GitHub review branch ka push already production approval nahi hai.
3. GitHub merge ke baad Netlify **Deploys** kholein. Connected continuous deployment ho to new build automatically start hoga.
4. Agar automatic deploy start na ho to linked repository/branch pehle check karein. Sahi connection ke baad **Trigger deploy → Deploy site** use karein. Is se live production publish ho sakti hai.
5. Success status **Published** hona chahiye; build log mein successful `npm run build` aur output `dist` ho. Sirf GitHub push ya cloud-environment Publish ko website deployment success na samjhein.
6. Build fail ho to deploy log ka relevant error share karein; force-push, reset database ya secret checks disable na karein.
7. Published website apne actual URL par kholein. PWA refresh/reopen karein; owner email login, correct stock and existing balances verify karein. Real sales/test payments/paid IMEI calls automatic smoke test ke taur par create na karein.
8. Mismatch aaye to staff entries pause karke previous Netlify deploy restore karein; database history delete na karein. Non-destructive migration ko blindly rollback na karein.

Prepared `dist` ZIP bhi delivery mein mil sakti hai. Yeh alternative manual Netlify upload ke liye hai; live upload bhi final production confirmation ke baad hi karein. Preferred workflow GitHub-reviewed deployment hai.

## Validation reproduce karna ho

Yeh commands **Codex `/workspace/PATNI-MOBILE-APP`** mein run hui hain; Codespace mein corresponding path **`/workspaces/PATNI-MOBILE-APP`** hai. Pehle correct folder aur `git status` check karein.

```bash
npm ci
npm test
python scripts/check-shop-ui.py
npm run build
```

Browser runner ko Python Playwright aur installed Chromium chahiye; `CHROMIUM_PATH` se custom browser select ho sakta hai. Runner sirf disposable local fixtures use karta hai. Production PWA test ko build ke baad local `vite preview` aur `APP_URL` ke saath run karein. Full results `SHOP-UPDATE-IMPLEMENTATION.md` mein hain.

## Staff ke liye guide

Daily shop operation, Stock In, Repeat, scanner, Sale, Pending, Money Entry, Edit/Delete aur reports ke complete Roman Urdu steps **SHOP-UPDATE-ROMAN-URDU.md** mein hain.
