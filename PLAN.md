# GrantPulse: Revised Plan (Phase 2)

_Last updated: 2026-11-26. Replaces the old `Spec_v3.md`._

## 0. Current status (read this first in a new session)

### Start here (read this first in a new chat)
**Where we stopped (2026-11-26, end of day):** modules A, B and C are all built and committed. **The showcase to the guide is on 2026-11-28**; the student will start a new chat on 2026-11-27 to plan **what and how to prepare** (start with that: e.g. demo rehearsal, likely questions, what to say about partial results). Module B: LLM extraction done for 6 of 22 schemes (partial results in README.md); the student reviewed 3 schemes on `/review` (ddrs, birac-big, kerala-scaleup, all approved; birac-big includes Section 8, which the answer key does not). Module C: done (import, fit score, history test, `/csr-funders`, README section). CSR data licence confirmed (ODC-By). The student presents **from their laptop** (`npm run dev`), not a deployed site.

**Ground rules from the student:**
- **Free tools only.** No paid APIs, paid tiers, subscriptions or billing; flag anything that could cost money before doing it. (This is why Dataful's CSR data was rejected.)
- **The student will not write gold rules.** Claude wrote them (see below); new gold files are also Claude's job, following the same blind process.
- **Work step by step:** do one item, report, and ask before the next. Commit only when the student says so.

**Next actions, in order:**
1. **Daily, by the student: `npm run guidelines -- extract`** until all 22 schemes are done. The `gemini-3.5-flash` free tier allows **about 20 requests a day**; the quota resets at midnight Pacific time (about 1:30 PM IST). Done with the current section finder (2026-11-26): birac-big, cgtmse, csr-rules-2021, ddrs, kerala-export, kerala-scaleup. **Left: 16 schemes ≈ 31 requests** (minority-research has 1 of its 2 replies cached). **On 2026-11-26 the quota ran out after only about 7 requests**, so this may take 4–5 more days. Replies are cached, so each run continues where the last stopped. Keep **one model for the whole run**; if `GEMINI_MODEL` changes, delete `llm-replies/` and `extracted/*.llm_*` and re-run everything. Commit the new `extracted/` and `llm-replies/` files after each run.
2. **Partial results are in README.md** (6 of 22 schemes, option A chosen by the student for the showcase; commit `d0fce2a` + README). **When all 22 are done: `npm run guidelines -- eval`**, read `data/guidelines/results/summary.md` with the student, and replace the "Partial results: 6 of 22 schemes" block in README.md with the final table. Eval scores only schemes every method finished with the current section finder (outputs without `inputMode` are stale and ignored). **Don't tune further against the gold:** the section finder was tuned while looking at gold-quote coverage, and the report must say so.
3. **Student: review ≥ 20 schemes on `/review`** (3 done on 2026-11-26: ddrs, birac-big, kerala-scaleup; the rest after step 1, so it uses the final extraction). Saving writes `src/data/reviewed-rules.json` (commit it).
4. **Module C (started 2026-11-26, student chose "full: page + evaluation"):** **done**: import, fit score, history test, `/csr-funders` page (checked by the student with the demo NGO), README section with the results table. **Don't retune the fit score** against `results/`: the student chose to report it as is.

**Waiting on the student (remind them, but don't block on it):**
- Spot-check about 5 gold files against their PDFs (suggested: cgtmse, standup-india, ddrs, csr-rules-2021, pmfme) and record the agreement, so the report can quantify the AI-written answer key. `docs/demo-script.md` has a "(fill in)" for this number. Offered help: a per-file checklist (gold rule + quote + page).
- A **dress rehearsal with Wi-Fi off** following `docs/demo-script.md` (OCR now works offline; check one real scan in the browser).
- The report: module A results are final (`data/eval/summary.md`, with the pre-deskew run in `data/eval/no-deskew/` for a before/after); module B after step 2. State that the gold rules were written by an AI model.

**Gemini setup facts:** free tier from Google AI Studio, no billing (**must stay off**). On 2026-11-24 `gemini-3.8-flash`, `gemini-3.7-flash` and `gemini-flash-latest` returned 503 "high demand" for free users; `gemini-3.5-flash` and `gemini-2.5-flash` worked. A 503 is overload, not quota. The `gemini-3.5-flash` free daily quota ran out after about 20 requests (2026-11-24 and again 2026-11-25).

**Practical notes for Claude in this repo (Windows):** most files use CRLF line endings, so scripted find-and-replace must normalise `
` first (or use the Edit tool). The `git checkout -- <file>` restore was blocked by the permission classifier; repair files in place instead.

### Done
| Date | What | Where |
|---|---|---|
| 2026-11-22 | Phase 1 dead code removed (live ingestion, autofill, keyword "semantic" matching, proposal drafter, utilization ledger, empty folders). Navigation updated. Commit `9e77088`. | See section 3 |
| 2026-11-22 | Google sign-in fixed. The cause was Supabase dashboard settings (Site URL and Redirect URLs), not code. | Supabase → Authentication → URL Configuration |
| 2026-11-22 | **Module A, session 1:** document checker built. Student tested it in the browser (about 90% successful reading, accepted). Commit `a651d29`. | `src/lib/docs/`, `src/app/documents/page.tsx` |
| 2026-11-23 | **Module A, session 2:** evaluation script, results and charts. The evaluation found 2 bugs, both fixed (see below). Commit `e694c64`. | `scripts/eval-docs.ts`, `data/eval/` |
| 2026-11-23 | **Module B, session 1:** the pipeline without the LLM: fixed rule format, section finder, grounding check, regex baseline, scoring, extract/eval script, and the gold-writing guide. **The LLM provider is not chosen yet.** | `src/lib/guidelines/`, `scripts/guidelines.ts`, `data/guidelines/` |
| 2026-11-24 | **Module B data + LLM.** Gemini free tier wired into `callLlm` (no SDK, replies cached). 22 official guideline PDFs downloaded with `sources.csv`. Section-finder fix (headings preceded by a bullet glyph such as U+F0B7) with a test. **22 gold files written by Claude** (blind, quotes verified). Tested on cgtmse only so far. | `src/lib/guidelines/llm.ts`, `text.ts`, `data/guidelines/` |
| 2026-11-25 | **Module B session 2.** Commit `a5abed2`. LLM run on 11/22 schemes before the free quota ran out. Section finder: 3 bugs fixed (contents-page lines taken as headings; headings that mention eligibility later in the line; roman-numbered list items ending a section). Short documents (< 30,000 characters) now go in whole (`extractionInput`). Gold quotes inside the extraction input: 91/128 → **118/128**. Regex baseline: one value → `EQUALS`; woman/SC-ST flags only as requirements; "and/or" left out. Regex F1 36.9% → **51.6%** (all 22). **Review screen** `/review` + catalog integration + source sentences on scheme pages. Evaluator compares text case-insensitively. 30 tests pass. | `src/lib/guidelines/text.ts`, `baseline-regex.ts`, `review.ts`, `src/app/review/`, `src/data/catalog.ts`, `reviewed-rules.json` |
| 2026-11-25 | **A + B → readiness.** Uploaded documents are evidence for "must hold X" rules (`buildFlagEvidence`): a checked document makes the rule pass ("Document checked"), an expired one makes it fail (also when the expiry date passed after upload), a failed one or none falls back to the profile ("Document failed checks" / "Self-declared"). Combined score (`combineReadiness`): every rule and every mandatory document counts one; score = met / total, each with its reason. Shown on the scheme page (Readiness fact, evidence pill per rule, note on self-declared passes). The what-if simulator still uses the profile only. 5 new tests (35 in total). Commit `7f46e63`. | `src/lib/ast-engine/evidence.ts`, `readiness.ts`, `evaluator.ts`, `src/context/AppContext.tsx` |
| 2026-11-25 | **README rewritten for Phase 2** (modules, data sources, results, limits). Module B results table is a placeholder. Commit `1a81225`. | `README.md` |
| 2026-11-25 | **Re-check documents against each other:** every upload re-checks the organisation's other documents; "Re-check all" button on the Documents page. Runs on stored fields (no OCR); catches orders that expired since upload. CIN now stored. Commit `5f99e92`. | `src/lib/docs/recheck.ts` |
| 2026-11-25 | **Readiness on the schemes list and home page** (cards show readiness with the rules/documents split; default sort is readiness). Commit `b55a43d`. | `src/app/schemes/page.tsx`, `src/app/page.tsx` |
| 2026-11-25 | **Demo data for the viva:** "Load demo organisations" (home and onboarding) builds 2 synthetic organisations through the real checks; ids `demo-…`, browser only, never written to Supabase, removable. Viva click path in `docs/demo-script.md`. Commit `5fb8c25`. | `src/lib/demo.ts`, `src/lib/docs/record.ts`, `docs/demo-script.md` |
| 2026-11-25 | **Offline OCR:** Tesseract engine and model served from `public/tesseract/` (git-ignored, ~30 MB, set up by `npm run ocr:offline`, run automatically by `predev`); CDN fallback. Commit `676d13a`. | `scripts/ocr-offline.ts`, `src/lib/docs/read-file.ts` |
| 2026-11-25 | **Deskew before OCR:** our own skew measurement (Tesseract's `rotateAuto` reported 0° on 8° images). Rotation 8° numbers 0% → 100%; correct verdicts on noisy images ≈68% → ≈84%. Commit `72ac19e`. | `src/lib/docs/deskew.ts`, `ocr-settings.ts`, `data/eval/` |
| 2026-11-25 | **Module C data:** India Data Portal "CSR Projects By Companies" downloaded by the student and profiled (see section 6). Commit `9359fa9`. | `data/csr/` |
| 2026-11-26 | **Module C steps 1–3.** Import (`npm run csr -- import`): 29 sectors → 14 Schedule VII causes; government funds (PM Relief Fund, Swachh Bharat Kosh, Clean Ganga, other central funds, ≈₹5,100 cr) and "Not Mentioned" never matched; districts dropped; 3 negative-amount rows skipped. Fit score (`rankFunders`): cause focus, location (All India counts half), track record (years with spend > 0), scale (log, ₹10 cr/yr = 1), optional project size; **equal weights, fixed before the test**; a reason per signal. History test (`npm run csr -- eval`, learn FY14-15…18-19, test FY19-20…20-21, 188 cause × state queries with ≥ 5 funders): fit P@10 **21.9%** / R@10 13.2%; past cause+state spend **41.2%** / 28.5%; largest overall 5.3%; random 3.1%. Leave-one-out: without location 13.2%, without scale 29.3%, without focus 23.0%. **Student decided to report as is** (no retuning). Cause: focus/location are shares that favour small specialised companies. 7 new tests (55 in total). | `src/lib/csr/`, `scripts/csr.ts`, `data/csr/results/` |
| 2026-11-26 | **Module C step 4: `/csr-funders` page** ("CSR funders" in the top menu). The NGO picks causes (pre-filled from the profile sector by keywords, `causesForSector`), states (pre-filled with the profile state) and an optional amount; nothing saved. Shows the organisation's CSR readiness from the catalog CSR rules (a warning for non-NGO entity types), the ranked companies with a reason per signal, a sort by "past spend on these causes in your states" (the evaluated baseline, `localSpendLakh`), and the test result and limits. The CSR data loads only on this page (dynamic import). Checked in headless Chrome with the default organisation: renders, no console errors; demo NGO not checked (needs sign-in). Demo script section 4. 57 tests. | `src/app/csr-funders/page.tsx`, `docs/demo-script.md` |

### Module A: what exists now
- `src/lib/docs/checks.ts`: pure validators with no imports. GSTIN check digit (tested against the GST documentation example `27AAPFU0939F1ZV`) and state code; PAN format, holder type (4th character) compared with the organisation type, and name initial (5th character); CIN structure and company type; Udyam, CSR-1 and 12A/80G URN formats; assessment-year validity → expiry date; Jaro-Winkler name matching (threshold 0.9).
- `src/lib/docs/analyze.ts`: `classifyDocument` (keywords), field extraction (`findPan`, `findGstin`, `findUrn`, `findUdyam`, `findCsr1`, `findCin`, `findName`), `repairByShape` (fixes OCR letter/digit swaps), `runChecks` (including cross-checks against PAN/GSTIN already saved), and `analyzeDocument` → `{docType, fields, checks, status}`. Status is one of `valid | expiring | mismatch | expired | unreadable`.
- `src/lib/docs/read-file.ts`: browser only. pdf.js reads the PDF text layer; if there is too little text, pages are rendered at 300 dpi and read with Tesseract OCR (`tesseract.js`, English). Files never leave the browser. Tesseract's engine and model are served from `public/tesseract/` (git-ignored; `npm run ocr:offline`, run by `predev`), so OCR works offline; CDN fallback if missing.
- `src/lib/docs/samples.ts`: **synthetic** sample documents built for the current organisation, in five variants: `valid | bad_checksum | wrong_pan | wrong_name | expired`. **The student has no real official documents**, so synthetic samples are the test data and will be the evaluation dataset.
- `src/app/documents/page.tsx`: upload or load a sample → automatic analysis → list of checks → editable read text (the checks re-run live) → save. Documents with failed checks are saved but marked FAILED. Only VERIFIED documents (status valid or expiring) count towards readiness. A new upload of the same type replaces the old one.
- `src/context/AppContext.tsx`: `addDocument(..., { analysis })` → `addAnalyzedDocument`. The check results are stored inside `ocrExtractedData` (a JSONB column in Supabase), so **no database migration was needed**.
- `src/lib/types.ts`: `UserDocument.textSource` gained `pdf_text_layer | ocr`; `ocrExtractedData` gained `checks`, `docStatus`, `validity` and `ocrConfidence`.
- Tests (57 in total on 2026-11-26, all pass): `docs-checks` (module A, every sample variant for two organisations), `guidelines` (module B incl. section finder and review), `readiness` (documents as evidence, combined score), `recheck`, `demo` (the two viva stories), `deskew`, `csr` (module C import, fit score, history test). Run them with `npm test` (Node's built-in runner, no extra packages).
- Old `src/lib/ocr/` (regex only) is still used for the types without full checks (FCRA, NGO Darpan, financials, proposal) and by `calculateDocumentReadiness`.

### Module A evaluation (session 2)
- Run with `npm run eval:docs` (about 4 minutes; Node + `tesseract.js` with the app's default settings, images drawn with `sharp`). The Tesseract model is cached in `data/eval/.cache/` (git-ignored).
- Dataset (kept small on purpose): 2 organisations × 6 document types × applicable tampering variants = 46 synthetic documents, each in 8 image conditions (clean, blur σ1.5/σ3, rotation 3°/8°, low contrast, JPEG q8, "phone photo" mix) = 368 OCR runs.
- Outputs: `data/eval/summary.md` (all tables), `results.csv` (one row per image), `ocr_accuracy.png`, `detection.png`, and `examples/` (one GST certificate in every condition).
- **Headline results (before deskew; see the Deskew bullet below):** clean, low-contrast, JPEG and phone-mix images give 100% correct registration numbers and 100% correct verdicts for every tampering variant (the phone mix has an 83% valid pass rate). Blur σ1.5 is still ≥83%. Rotation 3° gives 67–92%. Blur σ3 and rotation 8° break OCR (0–17%). **No tampered document was ever judged valid:** bad OCR leads to `unreadable` or `mismatch` (false alarms), never to a missed tampering.
- **Bugs the evaluation found and fixed:**
  1. OCR read the GSTIN's 14th character ("Z") as 2 or 7. `repairByShape` now supports fixed literal characters; the GSTIN shape is `DDLLLLLDDDDLXZX`. Number accuracy at rotation 3° went from 73.9% to 91.3%.
  2. A 12A/80G order whose validity line could not be read was marked `valid` (verified), so 1 expired order got through. It is now `unreadable` and does not count as verified. Missed tampering went from 3.1% to 0% for `expired`.
- **Deskew (2026-11-25):** `src/lib/docs/deskew.ts` measures the skew (projection profile over ±15°, adaptive dark/light cut-off) and the image is straightened by it before OCR; below 0.5° Tesseract's `rotateAuto` takes over. Shared by the app and the evaluation (`ocr-settings.ts`). Tesseract's `rotateAuto` alone fixed 3° but reported 0° on 8° images. Results: rotation 3° numbers 91.3% → 100%, rotation 8° 0% → 100%; correct verdicts over all noisy images ≈68% → ≈84%; unreadable ≈25–31% → 12.5–14.6%; still 0% missed tampering. The pre-deskew results are kept in `data/eval/no-deskew/` (`npm run eval:docs -- --no-deskew`). Only blur σ3 still fails.
- Possible further improvement (not needed): treat the name as fuzzy in the field-accuracy metric (the verdict already uses Jaro-Winkler).

### Module B: what exists now
- `src/lib/guidelines/schema.ts`: **the fixed format**. `PROFILE_FIELDS` is the only allowed field list (it mirrors `Organization`: entityType, udyamTier, turnoverInr, yearsOfOperation, state, sector, and the complianceFlags booleans). `ExtractedRule` is either `{field, operator, value, quote, page?}` or `{needs_human_judgement: true, quote}`. Also `validateRule` and `ruleKey` (field|operator|value, lists sorted).
- `src/lib/guidelines/text.ts`: `findEligibilitySections` (headings such as Eligibility, Who can apply, Documents required); `findQuote` (**the grounding check**: an exact match after normalisation, quotes of at least 4 words, works across line breaks, hyphenation and page breaks); `screenRules` (format check, then grounding check, then fills in the page); `sentences`.
- `src/lib/guidelines/baseline-regex.ts`: Baseline 1 (turnover, years, entity types, Udyam tier, and registration flags by keyword).
- `src/lib/guidelines/prompt.ts`: `freePrompt` (Baseline 2) and `fixedPrompt` (Proposed), plus `parseRulesJson`.
- `src/lib/guidelines/score.ts`: rule-level and field-level precision/recall/F1, exact whole-scheme match, and judgement counts; micro-averaged across schemes.
- `src/lib/guidelines/llm.ts`: **Gemini free tier** over plain REST (`fetch`, no SDK). Temperature 0. Every reply is cached in `data/guidelines/llm-replies/<hash>.txt` (hash of model + prompt), so re-runs cost no quota and results are reproducible. On a per-minute 429 it waits and retries; when the daily free quota runs out it stops with a message, and the next run continues from the cache. `npm run guidelines` loads `.env.local` via Node's `--env-file-if-exists`.
- `scripts/guidelines.ts`: `npm run guidelines -- extract` (PDF text through pdfjs, cached in `text/`; writes `extracted/<id>.<method>.json`) and `npm run guidelines -- eval` (validates the gold files, then writes `results/summary.md` and `per-scheme.csv`). Methods: `regex`, `llm_free`, `llm_fixed`, and `llm_fixed_unchecked` (the same LLM reply before the checks, to measure what the grounding check adds). Scanned PDFs are skipped with a message.
- `data/guidelines/README.md`: the gold-writing guide: file naming, `sources.csv`, the gold JSON format, the field table and **14 labelling conventions** (7–14 added 2026-11-24), plus the "Who wrote the current gold files" disclosure. `gold/_example.json` is an example built on invented text; files starting with `_` are not scored.
- **Data (2026-11-24):** 22 PDFs `data/guidelines/<id>.pdf` + `sources.csv` (URL, date, ministry, version notes); `text/` (page-text cache); `gold/<id>.json` (22 files, 128 items = 51 rules + 77 judgement; `annotator` and `annotation_note` fields); `extracted/` (regex for all 22; LLM methods for cgtmse only); `llm-replies/` (Gemini reply cache); `results/` (eval output; LLM rows cover 1 scheme only so far).
- **How the gold was written:** from `text/<id>.json` only, never opening `extracted/`; each quote checked with `findQuote` (pages filled in). Gold for a new PDF should follow the same process and conventions 1–14.
- Regex baseline on the 22 real PDFs (before any tuning): rule P 36.5%, R 37.3%.
- **Extraction input** (`extractionInput` in `text.ts`): documents under 30,000 characters go in whole (`whole_short`, 9 PDFs); longer ones are cut to their eligibility sections (`sections`, 13 PDFs); `whole_no_heading` if none is found (0 now). Every method gets the same input. Eval reports how many gold quotes are inside the input (118/128 = 92.2%, an upper bound on recall). Remaining misses: mse-cdp (member rules under an "SPV" heading), zed (PDF reading order puts the sentence before its heading), msme-scip 1 quote.
- **Review step** (`src/lib/guidelines/review.ts`, `src/app/review/`): the `llm_fixed` output, one card per item: source sentence + page (link to the official PDF at `#page=N`) beside the rule in plain English. Approve / edit (field, operator, value, or turn it into a judgement; **the quote can't be edited**) / reject. Judgement items can be kept as "manual checks". Saving is a server action that re-runs the format and grounding checks, takes the scheme metadata from `sources.csv` (not the browser), and writes `src/data/reviewed-rules.json`. It refuses in production (read-only file system; nobody can change the catalog through the public site). `catalog.ts` turns reviewed schemes into AST rules carrying `source` (quote, page, PDF, review): zed, cgtmse, sisfs, birac-big and csr-rules-2021 (the 4 CSR categories) replace the hand-typed rules; other schemes become new entries (no funding amount or deadline; at least one machine-checkable rule needed). Scheme pages show the quote under each rule, a "Rules extracted from PDF · reviewed" badge and an "Also required (checked by a person, not scored)" list.
- Limits: rules are a flat AND list (an OR between entity types is handled by `IN`; other ORs become `needs_human_judgement`). Criteria about the applicant's age, education or project cost aren't profile fields, so they become `needs_human_judgement`. Possible extension: add fields to `Organization` and `PROFILE_FIELDS` if many schemes need them.

### Conventions decided
- OCR runs **in the browser** (student's decision): it is private and needs no server.
- `tsconfig.json` has `allowImportingTsExtensions`. Files in `src/lib/docs/` import each other with a `.ts` extension so `node --test` can run them directly. Pages import them with the `@/lib/docs/...` alias and no extension.
- Every check states its limit: it shows a number is well-formed and consistent, **never** that it was actually issued.
- Synthetic data is always labelled ("SAMPLE DOCUMENT" header, `synthetic_demo` text source, Synthetic demo badge).
- **Free tools only** (student's rule, 2026-11-24). Module B uses the Gemini free tier; never enable billing or add paid services.
- **Gold rules are written by Claude**, not the student (student's decision, 2026-11-24): blind to method output, quotes verified, disclosed in each file and in the report.
- Before committing: run `npm run build`, `npm test`, and `npx eslint` on the changed files. The lint errors in older files (`any` types, and 1 in `AppContext.tsx` at the setState-in-effect line) were there before Phase 2. The `Date.now()` one was fixed on 2026-11-25.

### Known limits and open issues (module A)
- ~~Cross-checks only compare against documents already saved~~ (fixed 2026-11-25): every upload re-checks the organisation's other documents, and the Documents page has a "Re-check all" button (`src/lib/docs/recheck.ts`). It re-runs the checks on the stored fields (no OCR), so it also catches orders that expired since upload and profile changes. The CIN is stored from now on; older documents read it again from the stored text.
- ~~The first OCR run needs internet~~ (fixed 2026-11-25: local engine and model in `public/tesseract/`, same `4.0.0_best_int` model the evaluation measured; checked with a Node OCR run on the local model).
- The 12A/80G URN structure (PAN + section letter + year + serial) is based on the format as commonly described; check it against one public sample order if one can be found.

### Next steps, in order
1. ~~Student browser test~~ (done), ~~commit session 1~~ (done), ~~Module A session 2: evaluation~~ (done 2026-11-23, committed).
2. ~~"Re-check all" button~~, ~~document status in the eligibility trace~~ (both done 2026-11-25). ~~Deskew before OCR~~ (done 2026-11-25).
3. **Module B**
   - ~~Decision: LLM provider~~ (done 2026-11-24: Gemini free tier). ~~PDFs~~ (22, done). ~~Gold rules~~ (22, written by Claude, done).
   - ~~Module B, session 2: tune the section finder and regex baseline; review screen; source sentence on `src/app/schemes/`~~ (built 2026-11-25). **Still open:** finish the LLM run (free quota, about 2 more days), final eval, then the student's review of ≥ 20 schemes on `/review`.
4. Module C (CSR matching) only if time allows. ~~Confirm the dataset columns~~ (done 2026-11-25, section 6). Not started.
5. ~~Rewrite `README.md` for Phase 2~~ (done 2026-11-25); fill in the module B results after the final eval.

## 1. Why the scope changed

Phase 1 aimed to pull scheme data live from government and CSR portals. A feasibility study showed this can't work:

- The portals have no public APIs.
- They use CAPTCHAs and login sessions.
- Eligibility rules are published only as PDF notifications.

Phase 2 keeps the same problem, the same users (Indian MSMEs and NGOs) and the same core engine. The difference is that **every input is either downloaded once by hand or uploaded by the user**. Nothing in the running app depends on a government website.

**One-line pitch (revised 2026-11-27):** GrantPulse helps small NGOs and MSMEs avoid avoidable rejections: it finds the problems in their own paperwork before a funder does, tells them exactly what to fix, and only then says they are ready.

**How it does that (the technical claim):** it turns unstructured scheme guidelines and organisation documents into explained, evidence-backed readiness decisions.

## 2. New modules

| # | Module | Answers | Priority |
|---|---|---|---|
| A | Document checker (OCR plus offline validation) | "Does this organisation actually hold the right documents?" | **Core, build first** |
| B | Guideline PDF to rules | "What does this scheme actually require?" | **Core** |
| C | NGO to CSR funder matching (MCA data) | "Which companies are likely to fund this NGO?" | Extension, only if time allows |

A and B feed the existing AST rule engine, which combines them into a readiness score with a reason for every rule.

## 3. Existing code: keep, change, remove

### Keep (it works and stays central)
| Path | Role in Phase 2 |
|---|---|
| `src/lib/ast-engine/` (evaluator, rules, counterfactual) | Core engine. Runs the rules produced by module B and the facts checked by module A |
| `src/app/eligibility/`, `src/app/counterfactual/` | Readiness and what-if screens |
| `src/app/onboarding/`, `login/`, `signup/`, `auth/` | Organisation profile and accounts |
| `src/data/catalog.ts` | Becomes the store for **reviewed** rules produced by module B |
| `src/lib/supabase/`, `supabase/` | Storage |
| `src/lib/fsm/`, `src/app/pipeline/`, `src/components/kanban/` | Application tracker. Small, already works, keep as is |
| `src/components/provenance/` | Data source labels. Extend with "Extracted from PDF" and "Uploaded document" |

### Change (rework into the new modules)
| Path | Change |
|---|---|
| `src/lib/ocr/extractor.ts`, `validator.ts`, `src/app/documents/`, `src/app/api/ocr/` | Becomes **module A**. Add real OCR, checksums and cross-document checks (see section 4) |
| `src/lib/ingestion/csv-importer.ts`, `normalizer.ts`, `schemas.ts` | Reuse for the MCA CSR import in **module C** |
| `src/app/schemes/` | Show each rule with the PDF sentence it came from |

### Remove (dead code or out of scope)
| Path | Reason |
|---|---|
| `src/app/ingestion/`, `src/app/api/ingestion/` | Old live-import UI; there is no live source |
| `src/lib/autofill/`, `src/app/api/autofill/`, `scripts/run-autofill-benchmark.ts` | Form filling for portals we can't reach |
| `src/lib/semantic/`, `src/app/api/semantic-match/` | Overlap with a fixed keyword list, not real semantic matching; adds nothing to A, B or C |
| `src/lib/copilot/`, `src/app/copilot/`, `src/app/api/copilot/` | Template drafter. Out of scope (possible future work) |
| `src/app/compliance/` (utilization ledger and GFR 12-A draft) | Out of scope after sanction |
| `src/app/reconiq/`, `apps/api/`, `packages/sample-data/` | Empty leftover folders |
| `Spec_v3.md` | Superseded by this file (already deleted) |

Before deleting, check `src/components/layout/` (navigation) and `src/app/api/` for imports of the removed modules, then run `npm run build`.

## 4. Module A: Document checker

> **Status:** sessions 1 and 2 (evaluation) done; see section 0.

**Input:** documents uploaded by the user (PDF, JPG, PNG): PAN, GST REG-06, Udyam certificate, 12A and 80G orders, CSR-1.

**Pipeline**
1. **Text layer first.** For PDFs that already contain text, extract it directly. For scans and photos, run Tesseract OCR (start with `tesseract.js`; PaddleOCR is an option if accuracy is too low).
2. **Classify the document type** using keyword templates.
3. **Extract fields** with a template and regex per document type: number, name, address, dates.
4. **Validate**
   - GSTIN check digit (public base-36 algorithm).
   - The PAN inside the GSTIN (characters 3–12) matches the uploaded PAN.
   - The GSTIN state code (first 2 digits) matches the address state.
   - The PAN 4th character matches the entity type (T trust, C company, F firm, A association, ...).
   - The CIN structure (listing status, industry, state, year, company type) matches the profile.
   - 12A/80G registration number: the embedded PAN matches, and **the expiry date is calculated** from the validity years.
   - Udyam and CSR-1 number formats.
   - Names are consistent across all documents (Jaro-Winkler, with a set threshold).
5. **Output:** per document `valid | mismatch | expiring | missing`, fed into the AST engine as facts.

**Evaluation dataset (we build it ourselves; no public one exists)**
- Synthetic certificates generated from templates: valid ones, plus tampered ones (bad checksum, PAN mismatch, wrong entity type, expired).
- Noise variants (blur, rotation, low contrast) to imitate phone photos.
- Optional: a few real documents from people who agree, with personal details hidden.

**Metrics:** OCR field accuracy (clean vs noisy) and detection rate for each kind of tampering.

**Stated limit:** the checks prove a number is well-formed and consistent, not that it was actually issued. Confirming issuance needs the GST portal (CAPTCHA) or paid APIs; that is future work.

## 5. Module B: Guideline PDF to rules

> **Status:** session 1 (the pipeline without the LLM) done; see section 0.

**Input:** 20–30 official scheme guideline PDFs (e.g. PMEGP, CGTMSE, Stand-Up India, Mudra, ZED, ministry grants for NGOs, CSR rules), **downloaded by hand once** and stored in `data/guidelines/` together with a `sources.csv` file (URL, download date, scheme).

**Pipeline**
1. Extract text (scans go through module A's OCR).
2. Find the sections headed "Eligibility", "Who can apply" and "Documents required".
3. LLM extraction with a **fixed output format**: the model may only use the fixed list of profile fields, and it returns JSON in the existing AST shape.
4. **Grounding check:** every rule must quote the sentence it came from, and the code checks that the quote exists in the PDF text. If it doesn't, the rule is rejected.
5. Criteria that can't be checked by a machine (e.g. "viable project") are labelled `needs_human_judgement` instead of being forced into a rule.
6. **Review screen:** the source sentence beside the generated rule, with approve, edit or reject. Only approved rules go into the catalog.

**Correct answers for evaluation:** the rules for each PDF are written by hand **by the student** (not generated) and stored in `data/guidelines/gold/`.

**Comparison (results chapter)**
| Version | Description |
|---|---|
| Baseline 1 | Regex and keyword extraction only |
| Baseline 2 | LLM without the fixed output format |
| Proposed | LLM with the fixed output format plus the grounding check |

**Metrics:** precision and recall per rule and per field, exact whole-rule match, number of invented rules caught by the grounding check, and the share of criteria labelled `needs_human_judgement`.

## 6. Module C: CSR funder matching (extension)

**Data (confirmed 2026-11-25):** `data/csr/csr-projects-by-companies.csv`, India Data Portal "CSR Projects By Companies" (originally csr.gov.in, MCA), downloaded by the student, committed unchanged. Details and profile in `data/csr/README.md`:
- 36,664 project rows, 17 columns incl. `year`, `state_name`, `district_name`, `development_sector` (29 Schedule VII categories), `company_name`, `cin`, `amount_spent_in_lakhs` (₹ lakh).
- 7 financial years, `year` 2014-01-01 … 2020-01-01 (read as FY 2014-15 … 2020-21).
- **693 companies, almost all listed**; about half of national CSR spend. 444 companies appear in all 7 years.
- States reliable ("All India" 18% of rows, "Not Mentioned" 2%); **two thirds of rows have no district**, and some district names are wrong for their state (e.g. Prayagraj under Gujarat).
- Licence: **Open Data Commons Attribution License (ODC-By)**, confirmed by the student on the portal page 2026-11-26.
- Rejected: Dataful "CSR Master Data" (dataset 1612) has the same fields up to 2024-25 but is "Exclusive" (subscription) → breaks the free-tools rule. data.gov.in has only state totals. csr.gov.in has CAPTCHAs. Cite csr.gov.in as the original source. **No scraping.**

**Steps:** a one-time import script → standardise sectors to the Schedule VII categories → company profiles (sector share, locations, typical project size, consistency) → fit score (sector, location, capacity, consistency, plus AST eligibility rules) → ranked list with explanations.

**Evaluation:** test against history. With this data: build the profiles from FY 2014-15 … 2018-19, predict FY 2019-20 and 2020-21, and report precision@10 and recall against the "largest spenders" and "random" baselines. Match mainly on **sector and state**; district only as a bonus where present. State the limits (listed companies only, data ends FY 2020-21).

## 7. Timeline (about 6 weeks)

| Week | Coding | Student-only work, done alongside |
|---|---|---|
| 1 | Clean-up (section 3), Module A extraction and validation | Download the guideline PDFs, record their sources, start writing the correct rules |
| 2 | Module A synthetic dataset and evaluation; start the Module B pipeline | Continue the correct rules |
| 3 | Module B grounding check, review screen, evaluation script | Finish the correct rules |
| 4 | Connect A and B to the readiness score; testing | Run the comparisons and make results tables and charts |
| 5 | Module C if time allows; otherwise polish | Report draft |
| 6 | Bug fixes, demo data, deployment | Slides and viva preparation (walk through every module) |

**Critical path:** writing the correct rules for module B by hand. Start it in week 1.

## 8. Definition of done

- [x] Removed modules are deleted; `npm run build` passes with no dead routes in the navigation (done 2026-11-22).
- [x] Uploading a document produces a status for each check and a reason (built 2026-11-22; browser-tested by the student).
- [x] The synthetic tampered documents are detected, with the rates reported (`data/eval/summary.md`, 2026-11-23).
- [ ] At least 20 guideline PDFs are processed, reviewed and in the catalog, each rule linked to its source sentence.
- [ ] The three-way extraction comparison has a results table.
- [x] The readiness score combines extracted rules with checked documents, and every rule shows its reason (built 2026-11-25; extracted rules appear once reviewed on `/review`).
- [x] The README is updated: modules, data sources, limits (rewritten 2026-11-25; **the module B results table is a placeholder** until the Gemini run and final eval are done).
- [x] (Optional) CSR matching with the history-based evaluation (built 2026-11-26; `data/csr/results/summary.md`).

## 9. Viva talking points

- **"Is the data live?"** Scheme rules come from official PDFs, versioned and reviewed. Documents are uploaded by the user. The CSR data is an official MCA dataset, refreshed once a year (the same as its source).
- **"Why not scrape?"** No APIs, CAPTCHAs, and rules only exist in PDFs. That finding is why Phase 2 exists.
- **"How do you stop the LLM making rules up?"** A fixed output format plus a grounding check against the source text, with the results measured.
- **"Can you prove a document is genuine?"** No. We prove it is well-formed and consistent; checking with the issuing authority is future work.
