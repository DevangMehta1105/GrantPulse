# GrantPulse

**GrantPulse helps small NGOs and MSMEs avoid avoidable rejections.** It finds the problems in their own paperwork before a funder does, tells them exactly what to fix, and only then says they are ready.

In detail: GrantPulse helps Indian MSMEs and NGOs work out how ready they are to apply for a government scheme or a CSR category. It turns two kinds of unstructured input, **official scheme guideline PDFs** and **the organisation's own registration documents**, into a readiness score in which every rule and every document carries its reason. For NGOs it also ranks the companies most likely to fund their work, from public CSR spending data.

**What it does not do:** it does not crawl government or CSR portals, submit applications, or confirm with an issuing authority that a registration number was actually issued.

> Build history, decisions and the remaining work are in [PLAN.md](PLAN.md).

---

## How it fits together

```
 Guideline PDF ──► Module B: PDF to rules ──► human review ──► scheme catalog ─┐
                   (LLM, fixed format,       (/review)                        │
                    grounding check)                                          ▼
                                                                    Rule engine ──► readiness score
                                                                      ▲              (with a reason
 Uploaded document ──► Module A: document checker ──► evidence ───────┘               for every item)
                       (OCR, offline checks)
```

| Part | Where | What it does |
|---|---|---|
| **Module A: document checker** | `src/lib/docs/`, `/documents` | Reads a PAN card, GST certificate, Udyam certificate, 12A/80G order or CSR-1 registration in the browser (PDF text layer, or Tesseract OCR for scans and photos). Then checks it offline: GSTIN check digit and state code, PAN format and holder type, the PAN embedded in GSTIN and 12A/80G numbers, CIN structure, name consistency (Jaro-Winkler), and expiry dates. Each document gets a status: `valid`, `expiring`, `mismatch`, `expired` or `unreadable`. |
| **Module B: guideline PDF to rules** | `src/lib/guidelines/`, `scripts/guidelines.ts`, `/review` | Finds the eligibility sections of a scheme's guideline PDF and asks an LLM for rules in a **fixed format** (only the profile fields the rule engine knows). Every rule must quote its source sentence, and a **grounding check** rejects any rule whose quote is not in the PDF. Criteria a machine can't check are kept as `needs_human_judgement`. A person then approves, edits or rejects each rule on `/review`; only approved rules reach the catalog. |
| **Rule engine** | `src/lib/ast-engine/` | Evaluates AND/OR/NOT rule trees against the organisation profile and explains every rule. Uploaded documents are **evidence**: a checked document makes a "must hold X" rule pass, an expired one makes it fail, and without one the answer rests on the self-declared profile (and says so). |
| **Readiness score** | `src/lib/ast-engine/readiness.ts`, scheme page | Every scheme rule and every mandatory document counts as one requirement; the score is the share met. Each requirement shows its reason. |
| **Module C: CSR funder matching** | `src/lib/csr/`, `scripts/csr.ts`, `/csr-funders` | Ranks the companies that funded an NGO's causes before, from their reported CSR projects. The NGO picks its causes (14 groups of the Schedule VII sectors), its states and, optionally, the amount it seeks. Each company gets four signals with a reason each: cause focus, works in your states, track record, scale (plus project size if an amount is given), averaged with equal weights. The page also shows the NGO's own CSR readiness from the catalog's CSR rules. |
| Application tracker | `src/lib/fsm/`, `/pipeline` | Records an application from shortlist to sanction in a SHA-256 hash-linked history. You apply on the official portal yourself. |
| What-if simulator | `/counterfactual` | Shows which schemes would open up with more registrations. It uses the profile only, not documents. |

---

## Data sources

| Data | Source | Notes |
|---|---|---|
| Scheme rules | 22 official guideline PDFs in `data/guidelines/`, downloaded once by hand. URL, download date and version notes are in [`sources.csv`](data/guidelines/sources.csv). | Nothing in the running app contacts a government website. Rules reach the catalog only after human review (`src/data/reviewed-rules.json`). |
| Other catalog entries | Typed in by hand in [`src/data/catalog.ts`](src/data/catalog.ts), each with its official link and a "last verified" date, or "not yet verified". | |
| Organisation documents | Uploaded by the user. Read **in the browser**; files never leave it. | OCR works offline: `npm run dev` first copies the engine and model into `public/tesseract/` (`npm run ocr:offline`). Without them it falls back to a CDN. |
| Evaluation documents | **Synthetic**, generated from templates (`src/lib/docs/samples.ts`), always labelled "SAMPLE DOCUMENT". | No real official documents were available. |
| CSR spending (module C) | India Data Portal, "CSR Projects By Companies" (originally the National CSR Portal, csr.gov.in, MCA), downloaded once: [`data/csr/`](data/csr/README.md). Imported with `npm run csr -- import` into `src/data/csr-data.json`. | Licence: Open Data Commons Attribution (ODC-By). 36,664 projects by 693 listed companies, FY 2014-15 to 2020-21. Government funds (PM Relief Fund, Swachh Bharat Kosh, …) are never matched, as an NGO cannot receive them. |
| Answer key for module B | `data/guidelines/gold/`, 22 files, 128 items. | **Written by an AI model (Claude), not by a person**: blind to the methods' output, every quote verified against the PDF. See [`data/guidelines/README.md`](data/guidelines/README.md). |

Every record on screen carries a source label (curated catalog, uploaded file, synthetic demo); PDF-extracted rules also show their source sentence and page.

**Why not scrape the portals?** They have no public APIs, use CAPTCHAs and login sessions, and publish eligibility rules only as PDF notifications. That finding is why the project works from downloaded PDFs and uploaded documents.

---

## Results

### Module A: document checker
From `npm run eval:docs` ([full results](data/eval/summary.md)): 46 synthetic documents (2 organisations × 6 types × tampering variants) in 8 image conditions, 368 OCR runs.

- Clean, low-contrast, JPEG-compressed and "phone photo" images: **100%** of registration numbers read exactly; every tampering variant (bad checksum, wrong PAN, wrong name, expired) gets the right verdict on clean images.
- Rotated photos are straightened before reading (deskew, `src/lib/docs/deskew.ts`): 3° and 8° rotation now give **100%** of numbers (before: 91.3% and 0%; [results without deskew](data/eval/no-deskew/summary.md)). Mild blur (σ 1.5): 97.8%. Only heavy blur (σ 3) still breaks OCR (0%).
- Across all noisy images, correct verdicts rose from about 68% to about 84% with deskew.
- **No tampered document was ever judged valid.** Bad OCR leads to `unreadable` or a false alarm, never to a missed tampering.

### Module B: guideline PDF to rules
From `npm run guidelines -- eval` ([full results](data/guidelines/results/summary.md)). Three methods are compared on the 22 PDFs:

| Method | Description |
|---|---|
| Baseline 1 (`regex`) | Regex and keyword extraction |
| Baseline 2 (`llm_free`) | LLM without the fixed output format |
| Proposed (`llm_fixed`) | LLM with the fixed format and the grounding check |

> **Partial results: 6 of 22 schemes** (birac-big, cgtmse, csr-rules-2021, ddrs, kerala-export, kerala-scaleup; 2026-11-26). The LLM run uses the Gemini free tier, whose daily allowance (about 7–20 requests) covers only a few schemes a day; the run continues and this table will be replaced. These 6 are simply the first in alphabetical order, not chosen for their results, and they hold only **17 answer-key rules**, so one rule moves recall by about 6 points.

| Method | Rule precision | Rule recall | Rule F1 | Whole scheme exact | Rejected by grounding check |
|---|---|---|---|---|---|
| Baseline 1 (`regex`) | 81.8% | 52.9% | 64.3% | 0 of 6 | – |
| Baseline 2 (`llm_free`) | 0.0% | 0.0% | 0.0% | 0 of 6 | – |
| **Proposed (`llm_fixed`)** | **87.5%** | **82.4%** | **84.8%** | **3 of 6** | 1 item |

- **The fixed format is what makes LLM output usable.** Without it, the model often understands a rule but writes it in its own words: for ddrs it returned `organisation_type IN ["Society registered under Societies Registration Act, 1860 …", …]` instead of `entityType IN [Society, Trust, Section 8]`. The rule engine cannot run that, so it scores 0.
- **The proposed method** found 14 of the 17 rules, with 2 wrong ones (cgtmse: "must hold Udyam" instead of "Udyam tier is micro, small or medium"; birac-big: one entity type too many). It marked 18 items as needing human judgement (answer key: 20).
- **The grounding check** removed 1 item whose quote was not in the PDF (kerala-export); on these 6 schemes it did not change the rule scores.
- Regex on all 22 PDFs: rule F1 51.6%. 118 of the 128 answer-key quotes (92%) are inside the text the methods receive, which caps every method's recall.

### Module C: CSR funder matching
From `npm run csr -- eval` ([full results](data/csr/results/summary.md)): a test against history. Every method learns from FY 2014-15 to 2018-19 only; the right answers are the companies that actually spent money on each cause in each state in FY 2019-20 and 2020-21. 188 cause × state queries (those with at least 5 such companies).

| Method | Precision@10 | Recall@10 |
|---|---|---|
| **Fit score** (four signals, equal weights) | 21.9% | 13.2% |
| Baseline: biggest past spenders on this cause in this state | **41.2%** | **28.5%** |
| Baseline: biggest CSR spenders overall | 5.3% | 2.7% |
| Baseline: random (expected value) | 3.1% | 1.4% |

- The fit score finds about 4× as many real funders as ranking by overall size and 7× as many as chance, but the simple "past spend on this cause in this state" baseline does better still.
- **Why:** cause focus and location are shares, so they favour small, specialised companies; large companies that give across many causes and states repeat most reliably. Leaving out location hurts most (13.2%); leaving out scale or focus raises the score (29.3%, 23.0%).
- **The weights were fixed before the test and not changed after**; choosing them by the test result would make the test meaningless. The page offers the baseline as a second sort order.

---

## Getting started

```bash
npm install
npm run dev          # http://localhost:3000 (first sets up offline OCR files)
npm test             # unit tests (Node's built-in runner, no extra packages)
npm run build
```

### Environment (`.env.local`, see `.env.example`)

| Variable | Needed for |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Accounts and cloud storage (optional: without them, data stays in the browser's localStorage) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side database access (optional) |
| `GEMINI_API_KEY` | Module B extraction only. A **free** key from Google AI Studio; billing must stay off. |
| `GEMINI_MODEL` | Optional, default `gemini-3.5-flash`. Use one model for a whole evaluation run. |

### Supabase (optional)
1. Run `supabase/schema.sql` in the Supabase SQL editor (on an existing database, also run the files in `supabase/migrations/`).
2. Put the project URL and keys in `.env.local`.
If the database can't be reached, the app shows a banner and keeps working locally.

### Reproducing the evaluations

```bash
npm run eval:docs                  # Module A, about 4 minutes -> data/eval/
npm run guidelines -- extract      # Module B: PDF text, then each method -> data/guidelines/extracted/
npm run guidelines -- eval         # score against the answer key -> data/guidelines/results/
npm run csr -- import              # Module C: CSR CSV -> src/data/csr-data.json
npm run csr -- eval                # history test, a few seconds -> data/csr/results/
```

Every LLM reply is cached in `data/guidelines/llm-replies/` (keyed by model and prompt), so a re-run costs no quota and gives the same output. When the daily free quota runs out, the extraction stops with a message; run it again the next day and it continues from the cache.

### Reviewing extracted rules
Run the app locally and open `/review`. For each rule, read the source sentence (with a link to that page of the official PDF), then approve, edit or reject it. The quote itself can't be edited. Saving re-runs the format and grounding checks and writes `src/data/reviewed-rules.json`, which is committed with the code. Saving is disabled on a deployed site.

---

## Limits

- **A checked document is well-formed and consistent, not proven genuine.** Confirming that a number was issued needs the GST portal (CAPTCHA) or paid APIs; that is future work.
- **Profile details are self-declared.** Where no checked document backs a rule, the rule page says so.
- **OCR** is English only and fails on heavy blur. Tilts up to ±15° are straightened before reading. Documents are re-checked against each other after every upload and with "Re-check all".
- **Module B rules are a flat AND list.** An OR between entity types becomes `IN`; other ORs, and criteria outside the profile (age, education, project cost), become `needs_human_judgement`.
- **The answer key was written by an AI model**, and the section finder was tuned while looking at how many answer-key quotes it captured. Both are stated in the results.
- **Catalog entries built from PDFs** carry no funding amount or deadline; check the official source.
- **CSR matching** covers listed companies only (about half of national CSR spend), and the data ends in FY 2020-21. It matches on states only, because districts are missing for two thirds of projects. The data records projects, not which NGO ran them, so a ranking shows who funded this kind of work before, not who would fund a particular NGO or has an open call.

---

## Tech stack

Next.js 16 (App Router, TypeScript), Tailwind CSS v4, React Context, Zod, Supabase, pdf.js, Tesseract.js, Gemini API (free tier, plain REST), Node's built-in test runner.
