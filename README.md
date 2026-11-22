# GrantPulse

> **Phase 2 in progress.** See [PLAN.md](PLAN.md) for the revised scope, what is being removed, and the build plan. Parts of this README describe Phase 1 modules that are scheduled for removal.

A readiness portal for Indian MSMEs and NGOs. It tells an organisation how ready it is for each government scheme or CSR category, explains every eligibility rule it passes or fails, and lists what is missing.

**What GrantPulse does not do:** it does not crawl government or CSR portals, it does not submit applications anywhere, and it does not verify registration numbers with issuing authorities.

---

## Data sources

Every record on screen carries one of these labels:

| Label | Meaning |
|---|---|
| **Curated catalog** | Typed in by hand from official guidelines, in [`src/data/catalog.ts`](src/data/catalog.ts). Each entry links to its official source and shows its "last verified" date, or "not yet verified". |
| **Uploaded file** | Imported by a user from CSV/JSON. Not checked by GrantPulse. |
| **Live sandbox** | Reserved for the NIC e-invoice sandbox (test data only). **Not connected yet.** |
| **Synthetic demo** | Made-up data for demos and tests, including legacy rows from the old fixture data. |

Why there is no live scheme data: Indian government portals have no public scheme APIs, use CAPTCHAs and sessions, and publish rules in PDF notifications. An earlier version presented hand-written fixtures as "live crawls"; that code has been removed.

### Verifying a catalog entry

1. Open the entry's `sourceUrl` and compare the amounts, deadline and eligibility rules.
2. Correct the entry in `src/data/catalog.ts`.
3. Set `lastVerifiedAt` (ISO date) and `verifiedBy`, and bump `CATALOG_VERSION`.

Never set `lastVerifiedAt` without actually checking the source.

---

## Modules and their limits

| Module | What it does | Limits |
|---|---|---|
| Eligibility rules (`src/lib/ast-engine`) | Evaluates AND/OR/NOT rule trees against the organisation profile, with a reason for every rule. | Profile data is self-declared. Rules are only as good as the catalog entry. |
| What-if simulator | Shows which entries would pass if you held more registrations. | The total is a sum of listed maximums, not a forecast. Cost/time figures are rough, unsourced guesses. |
| Document vault | Checks that a registration number has the expected **format** (regex). | No OCR: scanned PDFs and images cannot be read; the user types the details. A well-formed fake number passes. Files are not stored. |
| Keyword overlap | Counts shared terms from a fixed ~70-word list. | Not a language model or learned embedding. |
| Application tracker | Records status from shortlist to sanction, in a SHA-256 hash-linked history. | You submit on the official portal yourself. The hash chain catches partial edits but is not tamper-proof: anyone with write access can rebuild it. |
| Proposal drafter | Fills a fixed template with profile facts. | Not AI-generated, not ready to file. Unknowns are `[placeholders]`; the budget split is illustrative. |
| Utilization ledger | Records expenses against a sanctioned amount and prints a **draft** UC in the Form GFR 12-A layout. | Does not audit. The draft must be certified by the authorised signatory. Budget-head percentages are illustrative, not from GFR. |
| Form field mapper (`src/lib/autofill`) | Maps profile fields onto form fields. | Tested only on synthetic forms with fictional funders. Leaves registration numbers, declarations and file uploads for the applicant; never invents values. |

---

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm run start
```

### Supabase (optional)

Without Supabase, data is kept in the browser (localStorage) and the catalog is built in.

1. Run `supabase/schema.sql` in the Supabase SQL editor.
2. **Existing databases:** also run `supabase/migrations/20261104_honest_source_type.sql`. It relabels old `scraped` rows as `legacy_fixture` and allows the `curated` source type. Writes fail until it has been run.
3. Put the project URL and anon key in `.env.local` (see `.env.example`).

If the database cannot be reached, the app shows a banner saying so.

---

## Tech stack

Next.js 16 (App Router, TypeScript), Tailwind CSS v4, React Context, `@dnd-kit`, Zod, Supabase, Web Crypto SHA-256.
