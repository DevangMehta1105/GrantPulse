# Hard questions: prepared answers (showcase, 2026-11-28)

How to answer: **give the short answer first, then the number, then the limit.** If you don't know something, say "I didn't measure that." Don't guess. A limit you state yourself costs you less than one the panel finds.

Numbers to know by heart:

| | |
|---|---|
| A | 46 synthetic documents × 8 image conditions = **368 OCR runs**. **0% of tampered documents judged valid.** About 84% correct verdicts on noisy images. Blur σ3 fails completely. |
| B | **22** official PDFs, **128** answer-key items (51 rules + 77 judgement). LLM scored on **6 schemes (17 rules)** so far. Proposed: P **87.5%**, R **82.4%**, F1 **84.8%**, 3/6 exact. Regex 64.3% (6) / 51.6% (all 22). Free LLM: 0%. Grounding check removed 1 item. 118/128 quotes (92%) reach the model. |
| C | 36,664 projects, 693 companies, FY 2014-15 to 2020-21. 188 queries. Fit score P@10 **21.9%**; past cause+state baseline **41.2%**; largest overall 5.3%; random 3.1%. |
| Code | 57 automated tests. Cost: ₹0 (free tools only). |

---

## 1. The problem and the idea

**Q: Who exactly is your user? Have you spoken to a single NGO?**
Small NGOs and MSMEs applying for government schemes and CSR money without a grants consultant. *Honest part:* I haven't run a formal user study. The problem comes from how the schemes work: rules sit in PDFs, documents expire, and a funder finds the mistakes. A user study with real NGOs is the main piece of future work. (Don't claim interviews you didn't do.)

**Q: Why can't the NGO just read the guideline and use a checklist?**
They can, and a careful one does. The tool does three things a checklist can't: it **reads their own documents and finds the mistakes** (an expired 80G, a GST certificate with the wrong PAN), it **links every requirement to the sentence and page** it came from, and it **combines both into a readiness verdict that says what to fix**. A checklist leaves the matching to the applicant.

**Q: ChatGPT can do all of this. What's new?**
A chat model gives an answer you can't check. Here, (1) every rule must quote a sentence that the code finds in the PDF, (2) rules go through human review before they count, (3) documents are checked by deterministic code (checksums, PAN structure, dates), not by a model, and (4) every part is measured against baselines. The contribution is **checked, explainable output with measured error rates**, not "an LLM reads PDFs".

**Q: Your topic changed. Did Phase 1 fail?**
The live-data approach failed, and I can show why: no public APIs, CAPTCHAs, rules only in PDFs. That finding is a result. The goal stayed the same (help NGOs and MSMEs get funded). Phase 2 uses only what an NGO can actually get: the official PDFs and its own documents.

**Q: So the data isn't live. Isn't it outdated?**
Scheme rules change rarely and only through a new notification (a new PDF). `sources.csv` records the URL and download date of each PDF. Updating means downloading the new PDF, re-running extraction, and reviewing it. *Limit:* nothing tells me automatically when a guideline changes. Example: the PMEGP PDF is the original 2008 text, and later revisions changed the project-cost limits (noted in `sources.csv`).

---

## 2. Module A: document checker

**Q: All your test documents are synthetic. Your 100% means nothing.**
Partly true, and I say so. The synthetic set tests two things: **the check logic** (text-only accuracy is 100%, so the rules are right) and **robustness to image damage** (blur, rotation, JPEG, low contrast, phone-photo mix). It doesn't test real-world layout variety, because I have no real certificates, and collecting them raises privacy problems. The documents are my own templates, so layout is easy for the classifier. Testing on real, consented, redacted documents is the next step.

**Q: A forger with a real GSTIN passes your check. So what does it prove?**
It proves the number is **well-formed and consistent** across documents, never that it was issued. I say that on every check. The goal is avoidable rejections, which means honest mistakes: expired orders, a certificate with another entity's PAN, a name spelled differently. It isn't a fraud detector. Confirming issuance needs the GST portal (CAPTCHA) or paid APIs.

**Q: What does "0% missed tampering" hide?**
When OCR misreads a document, the checks fail and the result is `mismatch` or `unreadable`, so the error makes the checker stricter, never more lenient. The cost is **false alarms**: under noise about 17% of valid documents are flagged, and 12.5–14.6% are unreadable. The user sees which check failed and can correct the read text.

**Q: Blur σ3 gives 0%. That's a normal phone photo.**
The phone-photo mix (mild blur, rotation, JPEG) still gives 100% correct numbers. σ3 is heavy blur. The checker reports it as *unreadable* and asks for a better scan. It never passes it.

**Q: Why Tesseract and not Google Vision or PaddleOCR?**
Free, works offline, and runs **in the browser**, so documents never leave the user's computer. Measured accuracy was enough after deskewing (rotation 8°: 0% → 100% correct numbers). PaddleOCR would need a server.

**Q: You wrote your own deskew. Why?**
Tesseract's automatic rotation reported 0° on 8° images, so OCR failed. I measure the skew with a projection profile over ±15° and straighten the image first. The before and after results are both kept (`data/eval/no-deskew/`).

**Q: Why a Jaro-Winkler threshold of 0.9?**
It's a common choice for name matching that allows small OCR or spelling differences. *Honest part:* I didn't tune it on data. Too low lets a different organisation through; too high flags spelling variants. Tuning it needs real name variants.

**Q: Explain the GSTIN check digit.**
The first 14 characters are mapped to base-36 values. Each value is multiplied by an alternating weight of 1 or 2, the two base-36 digits of each product are added, and the total is taken mod 36. The check character is (36 − remainder) mod 36. I tested it against the GST documentation example `27AAPFU0939F1ZV`. Characters 3–12 of the GSTIN are the PAN, and the first 2 are the state code. Both are cross-checked.

**Q: Is your 12A/80G number format correct?**
It follows the format as it's commonly described (PAN + section + year + serial). I haven't confirmed it against an official specification. It's listed as an open limit.

**Q: Why only 2 organisations and 46 documents?**
That's every document type × every applicable tampering variant × 8 image conditions. The size is kept small so the whole evaluation runs in about 4 minutes and can be reproduced (`npm run eval:docs`). More organisations would repeat the same templates and add no information.

---

## 3. Module B: guideline PDF to rules (the most likely target)

**Q: Your answer key was written by an AI and you're grading an AI. That's circular.**
I disclose it in every gold file and in the report. How the bias was limited: the key was written **blind** to every method's output, from the PDF text only. Every quote was verified by code to exist in the PDF. 14 labelling conventions are written down. And it was written by a different model family (Claude) from the one being tested (Gemini). *What's still missing:* independent human verification. **(If you did the spot-check of 5 files, give the agreement number here. If not, say: "I haven't verified it independently yet; that's the next thing I'll do.")**

**Q: 6 schemes and 17 rules. That isn't statistically meaningful.**
Agreed: one rule moves recall by about 6 points, so the numbers show direction and aren't final. The 6 schemes are the first in alphabetical order, not chosen for their results. The free Gemini tier allows about 20 requests a day, and the run continues daily with cached replies. The regex baseline is scored on all 22 (F1 51.6%).

**Q: Baseline 2 scores 0%. That's a strawman.**
It measures exactly what I claim: without the fixed format, the model writes rules the engine can't run. For ddrs it returned `organisation_type IN ["Society registered under Societies Registration Act, 1860 …"]` instead of `entityType IN [Society, Trust, Section 8]`. It may have understood the rule, but the output is unusable. *Fair point to concede:* a lenient semantic match would give it some credit. My metric measures "usable by the engine", not "understood".

**Q: The grounding check removed one item and changed no score. Why have it?**
It's a guarantee, not a way to raise the score. On these 6 schemes, Gemini at temperature 0 with the fixed format rarely invented quotes, and the check confirms that instead of assuming it. *Its limit:* it checks that the quote exists, not that the rule follows from it. Example: on cgtmse the model quoted a real sentence and turned it into "must hold Udyam" instead of "Udyam tier is micro, small or medium". Catching that is the job of the **human review step**, which is why only reviewed rules enter the catalog.

**Q: More than half the output is "needs human judgement". What did you actually automate?**
The answer key itself marks 77 of 128 items (60%) as judgement: "viable project", "experience in the field", age and education of the applicant. That's what the guidelines contain. Forcing those into fake rules would be worse. The machine-checkable part (entity type, Udyam tier, turnover, years, registrations) is automated, and the rest is listed for the user with its source sentence.

**Q: You tuned the section finder while looking at the answer key. That's leakage.**
Yes, and the report says so. I tuned it on **gold-quote coverage** (whether the right sentences reach the model: 91 → 118 of 128), never on method scores. It gives the same input to every method, so it doesn't favour one method. After that I stopped tuning.

**Q: 10 gold quotes never reach the model. Why?**
mse-cdp puts member rules under an "SPV" heading, zed's PDF reading order puts a sentence before its heading, and msme-scip misses one quote. That caps recall at 92%, and it's reported.

**Q: Why Gemini? Why not a local model or GPT?**
The rule for this project is **free tools only**. The Gemini free tier needs no billing. A local model (e.g. through Ollama) is a fair alternative: free, private, no quota, but slower on a laptop and probably less accurate. It's good future work, and the pipeline only needs one function (`callLlm`) changed.

**Q: Are your LLM results reproducible?**
Yes. Temperature 0, and every reply is cached under a hash of model + prompt (`data/guidelines/llm-replies/`). Re-running evaluation gives the same numbers without calling the API. One model for the whole run; if the model changes, everything is re-run.

**Q: Why not fine-tune a model?**
22 PDFs is not training data. Fine-tuning also costs money or GPUs, and the fixed format + grounding approach works without it.

**Q: Rules are a flat AND list. Real eligibility has ORs and exceptions.**
True. An OR between entity types becomes `IN`. Other ORs, and conditions on things that aren't profile fields (age, education, project cost), become `needs_human_judgement`. Adding fields to the profile is the extension.

**Q: Your definition of done says ≥ 20 schemes reviewed. How many are reviewed?**
3 so far (ddrs, birac-big, kerala-scaleup). The review waits for the extraction to finish, so it's done once on the final output.

---

## 4. Readiness (A + B together)

**Q: Why does every rule and document count equally?**
It's simple and explainable: "7 of 9 met, and here are the 2 to fix". I have no data to justify weights. The score is a to-do list, not a probability of approval.

**Q: Turnover and years of operation are self-declared. The user can lie.**
Yes. Only registrations are checked against documents today, and the page labels a pass as "Self-declared". Verifying the numbers from audited financial statements is the next module.

**Q: Does a high readiness score mean they'll get the grant?**
No. It means they won't be rejected for an avoidable reason we can check. Funding decisions also depend on the proposal, the budget and competition.

---

## 5. Module C: CSR funder matching

**Q: Your method loses to a simple baseline. Why present it?**
Because I fixed the method before testing and report what happened. Picking the method by its test result would make the test meaningless. It still finds 4× as many real funders as "largest companies" and 7× chance. The reason it loses is understood: cause focus and location are **shares**, so they favour small specialised companies, while large companies that give everywhere are the most reliable repeat funders. The page offers the baseline as a second sort order.

**Q: Then your contribution is worse than a sort.**
The contribution is a tested answer to "which signals predict CSR funding?". Location matters most (removing it: 21.9% → 13.2%), and scale is under-weighted. The correct next step is to choose weights on a separate validation year (learn on FY14-15 to 17-18, tune on 18-19) and then test once on 19-21. I didn't do that because I wanted one clean test.

**Q: You never check whether a company funded an NGO like this one.**
Correct. The data has no recipient names, so "whose priorities match this NGO" can't be tested. The test measures "who will fund this cause in this state again", and I say so.

**Q: The data ends in 2020-21 and covers only listed companies.**
Yes: 693 companies, about half of national CSR spend, FY 2014-15 to 2020-21. A newer dataset (Dataful, to 2024-25) is a paid subscription, which breaks the free-tools rule. csr.gov.in has CAPTCHAs, and I don't scrape. Licence: ODC-By, source cited.

**Q: Why exclude PM CARES / government funds?**
An NGO can't receive that money, so ranking them would be noise (about ₹5,100 crore excluded).

---

## 6. General and personal

**Q: How much of the code did you write yourself? Did you use AI?**
Answer honestly, and **before** they find out. Example: "I used Claude Code as a coding assistant. I made the design decisions (offline browser OCR, free tools only, fixed format + grounding, fixing the weights before testing, reporting results as they came out), ran the evaluations and reviewed the output. I can explain any file." **Be ready to open any file and explain it**: practise `checks.ts` (GSTIN), `text.ts` (`findQuote`), and `fit.ts`/`rankFunders`.

**Q: How do you know your code is correct?**
57 automated tests (`npm test`) cover every module, including the GST documentation example, every tampering variant and the two demo stories. The evaluations also found 2 real bugs that were then fixed (GSTIN "Z" read as 2/7; an unreadable 80G validity line treated as valid), which shows the evaluation does catch problems.

**Q: Privacy?**
Documents are read in the browser and never uploaded. Only the check results are saved. Demo data is synthetic, labelled, and never written to the database.

**Q: What does it cost to run?**
Nothing: Tesseract, pdf.js, the Gemini free tier, the Supabase free tier, and open data.

**Q: What would you do with 3 more months?**
(1) Test with 3–5 real NGOs and real, consented documents. (2) Verify turnover from audited statements. (3) Finish and review all 22 schemes, with an independent check of the answer key. (4) Tune the CSR weights on a validation year.

**Q: What's the weakest part of your project?**
Have one answer ready and give it directly: *"The evaluation data. Module A is synthetic, module B's answer key was written by an AI and only 6 schemes are scored so far, and module C can't test NGO fit. I state each of these, and each has a concrete next step."*

---

## Traps to avoid
- Don't say "verified" about documents. Say "checked".
- Don't call 84.8% the final module B result. Say "on 6 of 22 schemes so far".
- Don't defend the CSR fit score as better. Say it's tested and honestly reported.
- Don't claim a user study or NGO interviews.
- If asked "did you tune X on the test data?": the section finder yes (disclosed); the CSR weights and the evaluation methods no.
