# Scheme guideline PDFs (Module B)

Everything here is downloaded **once, by hand**, from official sources. Nothing is scraped.

## 1. Add a PDF

1. Download the official guideline PDF (e.g. PMEGP, CGTMSE, Stand-Up India, Mudra, ZED, NGO grant schemes, CSR Rules).
2. Save it as `data/guidelines/<scheme_id>.pdf`. The id is short, lower case, with no spaces, e.g. `pmegp.pdf` or `standup-india.pdf`.
3. Add one line to `sources.csv`:
   `pmegp,Prime Minister's Employment Generation Programme,https://...,2026-11-25,MSME,"revised guidelines 2022"`

Target: 20–30 PDFs. Prefer PDFs with selectable text. Scanned PDFs are skipped for now.

## 2. Write the gold rules (the hand-labelled answers)

For each PDF, create `gold/<scheme_id>.json` **by hand, from reading the PDF**. Don't copy it from the model's output; the gold file is what the model is scored against. Copy `gold/_example.json` as a starting point.

```json
{
  "scheme": "pmegp",
  "source": "pmegp.pdf",
  "method": "gold",
  "rules": [
    { "field": "entityType", "operator": "IN", "value": ["Proprietorship", "Partnership"], "quote": "<exact sentence from the PDF>", "page": 4 },
    { "needs_human_judgement": true, "quote": "<exact sentence>", "description": "why it can't be checked automatically" }
  ]
}
```

**Allowed fields.** Use only these. They are the fields of the organisation profile; the list lives in `src/lib/guidelines/schema.ts`.

| Field | Type | Operators | Values |
|---|---|---|---|
| `entityType` | list | `IN`, `EQUALS` | `Private Limited`, `LLP`, `Trust`, `Society`, `Section 8`, `Proprietorship`, `Partnership` |
| `udyamTier` | list | `IN`, `EQUALS` | `Micro`, `Small`, `Medium`, `None` |
| `turnoverInr` | number (rupees) | `GTE`, `LTE` | 5 crore = `50000000`, 25 lakh = `2500000` |
| `yearsOfOperation` | number | `GTE`, `LTE` | |
| `state` | text | `IN`, `EQUALS` | full state name, e.g. `"Maharashtra"` |
| `sector` | text | `CONTAINS`, `EQUALS`, `IN` | e.g. `"manufacturing"` |
| `complianceFlags.hasGstin` / `hasPan` / `hasUdyam` / `has12A` / `has80G` / `hasNgoDarpan` / `hasFcra` / `hasCsr1` | true/false | `EQUALS` | `true` |
| `complianceFlags.isWomanLed` / `isScStLed` / `isGreenfield` | true/false | `EQUALS` | `true`, only when it is a requirement |

**Labelling conventions.** Keep them consistent; the scores depend on it.

1. **One rule per criterion.** "Trusts, societies or Section 8 companies" is one rule: `entityType IN [...]`.
2. Include only what the **applicant must meet**. Skip funding amounts, procedures, deadlines and preferences ("priority to women entrepreneurs" is not a rule).
3. Anything the fields can't express is `needs_human_judgement`. Examples: applicant age, education, "viable project", "rural area", other documents.
4. A criterion that needs two fields becomes two rules (e.g. "registered under 12A and 80G" → `has12A` and `has80G`).
5. `quote`: copy the sentence from the PDF exactly (at least 4 words). `page` is optional.
6. If a scheme has different criteria for different categories (e.g. general vs special category), label the **general** category and add a `needs_human_judgement` item for the rest.

Added while writing the current gold files (2026-11-24); apply them to any new file too:

7. **Status vs document.** "Must be an MSME / MSE / micro enterprise" → `udyamTier` with the tiers named. "Must hold a Udyam registration" → `complianceFlags.hasUdyam`. A sentence that says both gives both rules.
8. **One value → `EQUALS`, several values → `IN`** (the scores compare the operator too).
9. **OR across two fields** ("SC/ST and/or women") → `needs_human_judgement`, because rules are a flat AND list.
10. **Document lists** are not criteria, unless the document is a registration the profile tracks (PAN, GST, Udyam, 12A, 80G, NGO Darpan, FCRA, CSR-1). Generic identity, age or caste proofs are skipped.
11. **Legal-form words:** "registered VO/NGO" → `Trust`, `Society`, `Section 8`; "company" → `Private Limited` (plus `Section 8` only if named); "individual" → `Proprietorship`; production co-operative society → `Society`. Several eligible forms listed as separate items become one `entityType IN` rule.
12. **Years:** "registered / incorporated / in existence / track record of N years" → `yearsOfOperation GTE N`; "incorporated not more than N years ago" → `LTE N`.
13. **Sector values** copy the PDF wording in lower case (e.g. `["manufacturing", "service"]`).
14. Skip **preferences** ("preferably", "priority to", "kept in view while selecting") and **post-sanction obligations** (keep working 5 years, display a sign-board).

### Who wrote the current gold files

The 22 files in `gold/` were written by **Claude Opus 5.5 (an AI model), not by a person**, at the student's request. Each file says so in its `annotator` field, and `annotation_note` records the scheme-specific decisions. To limit bias:
- they were written **blind**, from the PDF text only, before and without looking at any method's output in `extracted/`;
- the annotator is a different model family from the one being evaluated (Gemini);
- every quote was checked word for word against the PDF with the pipeline's own grounding check (`findQuote`).

**Report this as a limitation.** Recommended: the student checks a sample (e.g. 5 schemes) against the PDFs and reports how many items they agree with.

Check your files with `npm run guidelines -- eval`. It reports any file it can't read.

## 3. Run the pipeline

```
npm run guidelines -- extract     # PDF → text → rules for each method → extracted/
npm run guidelines -- eval        # extracted/ vs gold/ → results/summary.md
```

| Folder | Contents | Written by |
|---|---|---|
| `*.pdf`, `sources.csv` | the guidelines and where they came from | student |
| `gold/` | correct rules | student |
| `text/` | page text read from each PDF (cache) | script |
| `extracted/` | rules from each method | script |
| `results/` | scores | script |
