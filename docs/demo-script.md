# Showcase demo script (about 4 minutes, 5 with module C)

**The one idea to repeat:** *GrantPulse helps small NGOs and MSMEs avoid avoidable rejections. It finds the problems in their own paperwork before a funder does, tells them exactly what to fix, and only then says they are ready.*

Every module answers one question an NGO asks before applying:

| Question | Module |
|---|---|
| "Are my documents actually in order?" | A: document checker |
| "What does this scheme really require?" | B: rules from the official PDF |
| "Am I ready, and if not, what do I fix?" | Readiness (A + B in the rule engine) |
| "Which companies are likely to fund me?" | C: CSR funder matching |

Run the app locally (`npm run dev`, http://localhost:3000) so the review screen works. Everything shown is **synthetic**: say so once at the start.

## Before the showcase
1. Sign in first, so you aren't waiting on Google login live.
2. Go to **http://localhost:3000/onboarding** and click **Load demo organisations**. (On Home the card only appears when no organisation is selected or demo data is already loaded.)
3. Check the organisation menu (top right) lists *Asha Vidya Trust* and *Sunrise Precision Components Pvt Ltd*, both marked "Synthetic demo".
4. Don't run `npm run guidelines -- extract` before the demo (it changes files).
5. Afterwards, **Remove demo data** on Home clears only these two; real data is untouched.

## 0. The problem (on Home, ≈ 30 s)
Say:
- *Small NGOs and MSMEs lose grants for reasons they could have fixed: an expired 80G order, a certificate with the wrong PAN, a rule hidden on page 14 of a guideline PDF. The funder finds the problem after they apply; they get a rejection and lose months.*
- *Phase 1 tried to pull scheme data live from government portals. The portals have no APIs, use CAPTCHAs, and publish rules only as PDFs. So Phase 2 works from what the NGO can actually hold: the official PDFs and its own documents.*
- *Everything you'll see is synthetic demo data.*

## 1. Module A: "Are my documents actually in order?" (≈ 1 min)
Organisation: **Asha Vidya Trust**.
1. **Documents** page. Four saved documents: PAN, 12A, CSR-1 pass; the **80G order is expired** ("Expired on 2025-03-31").
2. Click a document to show the individual checks (format, PAN inside the number, name match, validity).
3. Say: *The trust's profile says "we have 80G". The document says it expired. A funder would find this; GrantPulse finds it first, privately: files never leave the browser.*
4. Say the limit: *the checks prove a number is well-formed and consistent across documents, not that it was issued.*
5. Optional: load the sample **GST certificate → "Another organisation's PAN"** and save it. The message reports the mismatch; then press **Re-check all**. Say: *a typing error by whoever issued or filled the certificate is caught before it costs an application.*

## 2. Readiness: "Am I ready, and what do I fix?" (≈ 1 min)
Still Asha Vidya Trust.
1. **Schemes** page: cards are sorted by readiness ("Readiness · N of M met", with rules and documents split).
2. Open a **CSR** category (e.g. *CSR: Education & Livelihood Skills*).
3. The rule **"Must hold Section 80G registration" fails**: label *Document expired*, reason "Your 80G approval order expired on …". Say: *it doesn't just say no; it says what to fix: renew the 80G order.*
4. 12A and CSR-1 show *Document checked*. Point at the Readiness figure: every rule and every mandatory document counts once.

Switch to **Sunrise Precision Components** (organisation menu).
5. Open **ZED**. Every eligibility rule passes (the Udyam rule shows *Document checked*), yet the scheme is **not ready**: ZED needs a GST certificate, and Sunrise's failed its checks (it carries another organisation's PAN). Say: *on the rules alone, Sunrise would apply and be rejected. Passing the rules is not the same as being ready to apply.*

## 3. Module B: "What does this scheme really require?" (≈ 1 min)
1. **More → Review extracted rules** (`/review`). Pick **ddrs**, **birac-big** or **kerala-scaleup** (already reviewed).
2. Each card: the **source sentence with its page** (link opens the official PDF at that page) beside the rule in plain English. Say: *an NGO doesn't have to read a 40-page PDF; every requirement comes with the exact sentence and page it came from.*
3. Show *approve / edit / reject*. Say: *the AI reads the PDF, but it can't make rules up: the quote can't be edited, and saving re-checks that it is really in the PDF (the grounding check).*
4. Open the collapsed *Removed by the automatic checks* list if the scheme has one: rules the model invented or misformatted, caught before review.
5. **Schemes** → open the same scheme: the quote appears under each rule, plus *Also required (checked by a person, not scored)*.
6. Say honestly: *extraction has finished for 6 of 22 schemes so far on the free Gemini tier (about 20 requests a day); the rest run daily and replies are cached.*

## 4. Module C: "Which companies are likely to fund me?" (≈ 1 min, optional)
Organisation: **Asha Vidya Trust**.
1. **CSR funders** (top menu). Causes and state are pre-filled from the profile (Education, Maharashtra); nothing is saved.
2. The top box reuses the CSR rules: the trust's CSR readiness, with the expired 80G listed as not met. Say: *fix this first; every company's CSR money needs it.*
3. Point at the first company's four reasons: cause focus, works in your states, track record, scale. Type an amount (e.g. 25 lakh) to add *Project size*.
4. Switch the sort to *past spend on these causes in your states*: this is the baseline that did better in the history test (precision@10 41.2% against 21.9%). Say: *I fixed the method before testing and report it as it came out; the data says big repeat givers are the safest bet.*
5. The box at the bottom states the test and the limits (listed companies only, data ends FY 2020-21).

## 5. Close (≈ 30 s)
Say:
- *Each module removes one reason an NGO gets rejected: documents out of order (A), requirements it didn't know about (B), and applying to funders who never fund its kind of work (C).*
- *Each one is measured against a baseline* (show one result if asked: `data/eval/ocr_accuracy.png`, `data/csr/results/summary.md`).
- *The remaining gap: turnover and years of operation are still self-declared. The next module verifies them from audited financial statements, the same way module A verifies registrations.*

## Likely questions (see PLAN.md section 9)
- **Why did the topic change?** The live-data approach was tested and failed (no APIs, CAPTCHAs, rules only in PDFs). That finding shaped Phase 2; the goal, helping NGOs and MSMEs get funded, never changed.
- **Is the data live?** No. Rules come from official PDFs, downloaded once and reviewed; documents are uploaded by the user.
- **How do you stop the LLM inventing rules?** Fixed output format plus the grounding check; the effect is measured (`data/guidelines/results/summary.md`).
- **Can you prove a document is genuine?** No: well-formed and consistent only. Checking with the issuing authority needs CAPTCHA-protected portals or paid APIs.
- **What if the NGO types a false turnover?** Today turnover and years come from the profile and are trusted; only registrations are checked against documents. Verifying the numbers from audited statements is the planned next module.
- **Who wrote the answer key?** An AI model (Claude), blind to the methods' output, every quote verified; you spot-checked N files (fill in).
