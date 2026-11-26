/**
 * Module C: CSR funder matching.
 *
 *   npm run csr -- import    data/csr/csr-projects-by-companies.csv → src/data/csr-data.json
 *   npm run csr -- eval      history test: learn from FY 2014-15 … 2018-19, check against 2019-20
 *                            and 2020-21 → data/csr/results/summary.md, per-query.csv
 *
 * The output is one row per company × financial year × cause × state (see src/lib/csr/import.ts).
 * The import checks that no project or rupee is lost on the way.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { importCsr } from "../src/lib/csr/import.ts";
import { CAUSES, causeLabel } from "../src/lib/csr/causes.ts";
import { evaluate, summarise, K } from "../src/lib/csr/evaluate.ts";
import type { CsrData } from "../src/lib/csr/import.ts";

const RAW = "data/csr/csr-projects-by-companies.csv";
const OUT = "src/data/csr-data.json";
const SOURCE = "India Data Portal, \"CSR Projects By Companies\" (originally the National CSR Portal, csr.gov.in, MCA); downloaded 2026-11-25";

const crore = (lakh: number) => `₹${(lakh / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })} cr`;

function runImport() {
  const { data, report } = importCsr(readFileSync(RAW, "utf8"), SOURCE);

  // One row per line keeps the file diff-friendly and still compact.
  const { rows, ...meta } = data;
  const json = JSON.stringify(meta, null, 2).replace(/\n}$/, `,\n  "rows": [\n${rows.map((r) => "    " + JSON.stringify(r)).join(",\n")}\n  ]\n}\n`);
  JSON.parse(json); // sanity: still valid JSON
  writeFileSync(OUT, json);

  const projects = rows.reduce((n, r) => n + r[4], 0);
  const spent = rows.reduce((n, r) => n + r[5], 0);
  console.log(`Read ${report.projectRows} project rows; skipped ${report.skipped.length}.`);
  for (const s of report.skipped.slice(0, 10)) console.log(`  row ${s.row}: ${s.reason}`);
  console.log(`Wrote ${OUT}: ${rows.length} rows, ${data.companies.length} companies, ${data.years.length} years (${data.years[0]} … ${data.years.at(-1)}), ${data.states.length} state values.`);
  console.log(`Totals kept: ${projects} projects, ${crore(spent)} spent.`);
  if (projects + report.skipped.length !== report.projectRows) throw new Error("Project count does not add up");

  console.log("\nSpend by cause (all years):");
  const byCause = new Map<number, { p: number; s: number }>();
  for (const r of rows) { const a = byCause.get(r[2]) ?? { p: 0, s: 0 }; a.p += r[4]; a.s += r[5]; byCause.set(r[2], a); }
  for (const [c, a] of [...byCause].sort((x, y) => y[1].s - x[1].s))
    console.log(`  ${causeLabel(data.causes[c]).padEnd(34)} ${String(a.p).padStart(6)} projects  ${crore(a.s).padStart(12)}`);
}

const TRAIN = ["2014-15", "2015-16", "2016-17", "2017-18", "2018-19"];
const TEST = ["2019-20", "2020-21"];
const MIN_RELEVANT = 5;

function runEval() {
  const data = JSON.parse(readFileSync(OUT, "utf8")) as CsrData;
  const r = evaluate(data, { trainYears: TRAIN, testYears: TEST, causes: CAUSES.map((c) => c.id), minRelevant: MIN_RELEVANT });
  console.log(`${r.queries.length} queries (cause + state with ≥ ${MIN_RELEVANT} funders in the test years); pool ${r.pool} companies.`);
  for (const m of summarise(r))
    console.log(`  ${m.method.padEnd(24)} P@${K} ${(m.precision * 100).toFixed(1).padStart(5)}%  R@${K} ${(m.recall * 100).toFixed(1).padStart(5)}%  hit ${m.queriesWithHit}/${r.queries.length}`);
  writeResults(r);
  return r;
}

const RESULTS = "data/csr/results";
const p1 = (x: number) => `${(x * 100).toFixed(1)}%`;
const LABEL: Record<string, string> = {
  fit: "**Fit score** (focus, location, track record, scale; equal weights)",
  "fit minus focus": "Fit score without cause focus",
  "fit minus location": "Fit score without location",
  "fit minus consistency": "Fit score without track record",
  "fit minus scale": "Fit score without scale",
  past_cause_state: "Baseline: biggest past spenders on this cause in this state",
  largest: "Baseline: biggest past CSR spenders overall",
  random: "Baseline: random (expected value)",
};

function writeResults(r: ReturnType<typeof evaluate>) {
  mkdirSync(RESULTS, { recursive: true });
  const n = r.queries.length;
  const table = (scores: ReturnType<typeof summarise>, methods: string[]) => [
    `| Method | Precision@${K} | Recall@${K} | Queries with ≥ 1 correct |`,
    "|---|---|---|---|",
    ...scores.filter((s) => methods.includes(s.method)).map((s) => `| ${LABEL[s.method]} | ${p1(s.precision)} | ${p1(s.recall)} | ${s.queriesWithHit.toFixed(0)} / ${n} |`),
  ].join("\n");
  const all = summarise(r);
  const main = ["fit", "past_cause_state", "largest", "random"];
  const ablation = ["fit", "fit minus focus", "fit minus location", "fit minus consistency", "fit minus scale"];
  const mean = (f: (q: (typeof r.queries)[number]) => number) => r.queries.reduce((s, q) => s + f(q), 0) / n;
  const recallCeiling = mean((q) => Math.min(K, q.relevant) / q.relevant);
  const knownShare = mean((q) => q.relevantKnown / q.relevant);

  const byCause = CAUSES.map((c) => {
    const qs = r.queries.filter((q) => q.cause === c.id);
    if (!qs.length) return null;
    const s = summarise(r, (q) => q.cause === c.id);
    const get = (m: string) => p1(s.find((x) => x.method === m)!.precision);
    return `| ${c.label} | ${qs.length} | ${get("fit")} | ${get("past_cause_state")} | ${get("largest")} |`;
  }).filter(Boolean);

  const md = `# Module C: CSR funder matching, history test

_Generated by \`npm run csr -- eval\`. Data: ${SOURCE}._

## Set-up
- **Learn from:** FY ${TRAIN[0]} … ${TRAIN.at(-1)} (${TRAIN.length} years). **Test on:** FY ${TEST.join(" and ")}. Every method sees only the learning years.
- **Queries:** every cause × state with at least ${MIN_RELEVANT} companies that spent money on that cause in that state in the test years: **${n} queries** (${new Set(r.queries.map((q) => q.cause)).size} causes). "All India" and "Not mentioned" are not states and are not queried; government funds are not causes an NGO can receive.
- **Right answers:** the companies that spent > ₹0 on the cause in that state in the test years (on average ${mean((q) => q.relevant).toFixed(1)} per query).
- **Scored:** each method's top ${K}. Precision@${K} = correct / ${K}; recall@${K} = correct / all right answers; macro-averaged over queries.
- **Candidate pool:** ${r.pool} companies with CSR spend in the learning years. On average ${p1(knownShare)} of the right answers are in the pool (the rest started reporting only in the test years, so no method can find them).
- Recall@${K} cannot reach 100% when a query has more than ${K} right answers; the best possible average is **${p1(recallCeiling)}**.
- **The fit score's weights were fixed (equal) before this test was run and were not changed after.** Project size is not used here (the data has no NGO asks).

## Results
${table(all, main)}

**Reading:** the fit score finds far more real funders than ranking by overall size (×${(all[0].precision / all.find((s) => s.method === "largest")!.precision).toFixed(1)}) or chance (×${(all[0].precision / all.find((s) => s.method === "random")!.precision).toFixed(1)}), but the simple baseline "biggest past spenders on this cause in this state" does better still (${p1(all.find((s) => s.method === "past_cause_state")!.precision)} against ${p1(all[0].precision)}).

## What each signal adds (leave one out)
${table(all, ablation)}

## Why the simple baseline wins
- **Cause focus** and **location** are shares: they reward small, specialised companies (e.g. a company that put 85% of a ₹0.6 cr budget into education in Maharashtra). Large companies spread money over many causes and states, so their shares look low, yet they fund the most projects every year and are the safest prediction of who funds a cause in a state next year.
- **Scale** is capped at ₹10 cr a year, so it cannot tell a ₹50 cr giver from a ₹1,000 cr one.
- Leaving out location hurts most (${p1(all.find((s) => s.method === "fit minus location")!.precision)}): where a company worked before is the strongest signal. Leaving out scale or focus raises the score (${p1(all.find((s) => s.method === "fit minus scale")!.precision)} and ${p1(all.find((s) => s.method === "fit minus focus")!.precision)}). Neither change was adopted: picking the method by its test result would make the test meaningless.
- The test asks "who will fund this cause in this state again?". The fit score was designed to ask "whose priorities match this NGO?", which favours focused companies. The data has no record of which NGOs each company funded, so the second question cannot be tested with it.

## By cause (precision@${K})
| Cause | Queries | Fit score | Past cause + state | Largest overall |
|---|---|---|---|---|
${byCause.join("\n")}

## Limits
- Listed companies only (693, about half of national CSR spend); data ends FY 2020-21.
- "Funded the cause in the state" is a proxy for "would fund this NGO"; the data names projects, not the NGOs that ran them.
- States only: districts are missing for two thirds of projects and sometimes wrong.

Per-query numbers: \`per-query.csv\`.
`;
  writeFileSync(`${RESULTS}/summary.md`, md);
  const csv = [
    ["cause", "state", "relevant", "relevant_in_pool", ...r.methods.map((m) => `hits_${m.replace(/ /g, "_")}`)].join(","),
    ...r.queries.map((q) => [q.cause, `"${q.state}"`, q.relevant, q.relevantKnown, ...r.methods.map((m) => +q.hits[m].toFixed(3))].join(",")),
  ].join("\n") + "\n";
  writeFileSync(`${RESULTS}/per-query.csv`, csv);
  console.log(`\nWrote ${RESULTS}/summary.md and per-query.csv`);
}

const cmd = process.argv[2];
if (cmd === "import") runImport();
else if (cmd === "eval") runEval();
else {
  console.log("Usage: npm run csr -- import | eval");
  process.exit(1);
}
