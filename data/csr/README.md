# CSR spending data (module C)

**Status (2026-11-26):** import, fit score, history test and the `/csr-funders` page built.
- `npm run csr -- import` → `src/data/csr-data.json` (one row per company × year × cause × state; 29 sectors grouped into 14 causes in `src/lib/csr/causes.ts`; districts dropped; 3 rows with a negative amount spent skipped).
- `npm run csr -- eval` → `results/summary.md`, `results/per-query.csv`. The fit score (P@10 21.9%) beats largest-spenders (5.3%) and random (3.1%) but loses to "biggest past spenders on this cause in this state" (41.2%). Kept as is by the student's decision: the weights were fixed before the test and not changed after.

`csr-projects-by-companies.csv`: the raw download, unchanged. One row = one CSR project of one company in one financial year.

**Source:** India Data Portal, "CSR Projects By Companies"
https://ckandev.indiadataportal.com/dataset/corporate-social-responsibility-csr/resource/a5abe807-e054-4127-a00a-61a5c3ebbbac
Originally from the National CSR Portal (csr.gov.in), Ministry of Corporate Affairs.

Not used: Dataful "CSR Master Data" (dataset 1612) has the same fields up to 2024-25 but is marked "Exclusive" (subscription), which breaks the free-tools rule unless the university provides access.

## Source record

| Field | Value |
|---|---|
| File name | `csr-projects-by-companies.csv` (9.1 MB) |
| Downloaded from | India Data Portal (URL above) |
| Downloaded on | 2026-11-25 |
| Licence | **Open Data Commons Attribution License (ODC-By)**, as shown on the portal page (confirmed by the student, 2026-11-26). Use and sharing are allowed with attribution: cite India Data Portal and the National CSR Portal (csr.gov.in), MCA. |
| Years covered | 7 financial years; the `year` column reads 2014-01-01 … 2020-01-01 (taken to mean FY 2014-15 … 2020-21) |

## What is in it (profiled 2026-11-25)

- 36,664 rows, 17 columns: `id, year, state_name, state_code, district_name, district_code, csr_project_name, development_sector, company_name, cin, company_class, company_type, roc, company_category, listing_status, project_outlay_amount_in_lakhs, amount_spent_in_lakhs`. Amounts are in ₹ lakh.
- **693 companies, almost all listed** (36,461 rows "Listed"). Not every CSR-spending company: about ₹5,600–11,900 crore a year, roughly half of the national CSR total. 444 companies appear in all 7 years.
- 29 development sectors (Schedule VII categories); "Not Mentioned" on 1,572 rows (4%).
- Location: 37 state values, including "All India" (6,749 rows) and "Not Mentioned" (667). **About two thirds of rows give no district** (district code `000`). District names are sometimes wrong for their state (e.g. "Prayagraj" under Gujarat, 360 rows), so states are reliable and districts only roughly.
- 3,624 rows (10%) report ₹0 spent.

## Consequences for module C

- Fit by **sector** and **state** is well supported; district only as a bonus where present.
- The history-based evaluation must use these years: e.g. build profiles on FY 2014-15 … 2018-19 and predict FY 2019-20 … 2020-21 (PLAN.md section 6 assumed FY15–22 / FY23–24).
- Results describe large, listed companies only; state that limit in the report.
