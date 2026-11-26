# Viva demo script (about 3 minutes, 4 with module C)

Run the app locally (`npm run dev`, http://localhost:3000) so the review screen works. Everything shown is **synthetic**: say so once at the start.

## Before the viva
1. Open the home page and click **Load demo organisations** (or use the card on the onboarding page).
2. Check the organisation menu (top right) lists *Asha Vidya Trust* and *Sunrise Precision Components Pvt Ltd*, both marked "Synthetic demo".
3. Afterwards, **Remove demo data** clears only these two; real data is untouched.

## 1. Module A: documents are checked, not trusted (≈ 1 min)
Organisation: **Asha Vidya Trust**.
1. **Documents** page. Four saved documents: PAN, 12A, CSR-1 pass; the **80G order is expired** ("Expired on 2025-03-31").
2. Click a document to show the individual checks (format, PAN inside the number, name match, validity).
3. Say: *the checks prove a number is well-formed and consistent across documents, not that it was issued.*
4. Optional: load the sample **GST certificate → "Another organisation's PAN"** and save it. The message reports the mismatch; then press **Re-check all**.

## 2. Readiness: documents change the answer (≈ 1 min)
Still Asha Vidya Trust.
1. **Schemes** page: cards are sorted by readiness ("Readiness · N of M met", with rules and documents split).
2. Open a **CSR** category (e.g. *CSR: Education & Livelihood Skills*).
3. The profile *claims* 80G, but the rule **"Must hold Section 80G registration" fails**: label *Document expired*, reason "Your 80G approval order expired on …".
4. 12A and CSR-1 show *Document checked*. Point at the Readiness figure: every rule and every mandatory document counts once.

Switch to **Sunrise Precision Components** (organisation menu).
5. Open **ZED**. Every eligibility rule passes (the Udyam rule shows *Document checked*), yet the scheme is **not ready**: ZED needs a GST certificate, and Sunrise's failed its checks (it carries another organisation's PAN). Say: *passing the rules is not the same as being ready to apply.*

## 3. Module B: rules come from the PDF, with the sentence (≈ 1 min)
1. **More → Review extracted rules** (`/review`). Pick a scheme.
2. Each card: the **source sentence with its page** (link opens the official PDF at that page) beside the rule in plain English.
3. Show *approve / edit / reject*. Say: *the quote can't be edited, and saving re-checks that it is really in the PDF (the grounding check).*
4. Open the collapsed *Removed by the automatic checks* list if the scheme has one: rules the model invented or misformatted, caught before review.
5. On a scheme page whose rules were reviewed: the quote appears under each rule, plus *Also required (checked by a person, not scored)*.

## 4. Module C: which companies might fund this NGO (≈ 1 min, optional)
Organisation: **Asha Vidya Trust**.
1. **CSR funders** (top menu). Causes and state are pre-filled from the profile (Education, Maharashtra); nothing is saved.
2. The top box reuses the CSR rules: the trust's CSR readiness, with the expired 80G listed as not met. Say: *the same rules apply whichever company funds you.*
3. Point at the first company's four reasons: cause focus, works in your states, track record, scale. Type an amount (e.g. 25 lakh) to add *Project size*.
4. Switch the sort to *past spend on these causes in your states*: this is the baseline that did better in the history test (precision@10 41.2% against 21.9%). Say: *I fixed the method before testing and report it as it came out; the data says big repeat givers are the safest bet.*
5. The box at the bottom states the test and the limits (listed companies only, data ends FY 2020-21).

## Likely questions (see PLAN.md section 9)
- **Is the data live?** No. Rules come from official PDFs, downloaded once and reviewed; documents are uploaded by the user.
- **How do you stop the LLM inventing rules?** Fixed output format plus the grounding check; the effect is measured (`data/guidelines/results/summary.md`).
- **Can you prove a document is genuine?** No: well-formed and consistent only. Checking with the issuing authority needs CAPTCHA-protected portals or paid APIs.
- **Who wrote the answer key?** An AI model (Claude), blind to the methods' output, every quote verified; you spot-checked N files (fill in).
