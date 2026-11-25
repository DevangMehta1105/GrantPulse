# Viva demo script (about 3 minutes)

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

## Likely questions (see PLAN.md section 9)
- **Is the data live?** No. Rules come from official PDFs, downloaded once and reviewed; documents are uploaded by the user.
- **How do you stop the LLM inventing rules?** Fixed output format plus the grounding check; the effect is measured (`data/guidelines/results/summary.md`).
- **Can you prove a document is genuine?** No: well-formed and consistent only. Checking with the issuing authority needs CAPTCHA-protected portals or paid APIs.
- **Who wrote the answer key?** An AI model (Claude), blind to the methods' output, every quote verified; you spot-checked N files (fill in).
