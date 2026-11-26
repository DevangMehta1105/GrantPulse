import { test } from "node:test";
import assert from "node:assert/strict";
import { CAUSES, GOVT_FUND, UNKNOWN_CAUSE, causeOf, fyOf, normaliseState, ALL_INDIA, STATE_NOT_MENTIONED } from "../src/lib/csr/causes.ts";
import { importCsr, parseCsv } from "../src/lib/csr/import.ts";

test("parseCsv handles quoted commas, escaped quotes and CRLF", () => {
  assert.deepEqual(parseCsv('a,b\r\n"x, y","say ""hi"""\r\n'), [["a", "b"], ["x, y", 'say "hi"']]);
});

test("every raw sector maps to exactly one cause; unknown sectors are refused", () => {
  const all = CAUSES.flatMap((c) => c.sectors);
  assert.equal(new Set(all).size, all.length, "a sector is listed under two causes");
  assert.equal(causeOf("Education"), "education");
  assert.equal(causeOf("Poverty, Eradicating Hunger, Malnutrition"), "poverty_nutrition");
  assert.equal(causeOf("Swachh Bharat Kosh"), GOVT_FUND);
  assert.equal(causeOf("Not Mentioned"), UNKNOWN_CAUSE);
  assert.throws(() => causeOf("Space Exploration"));
});

test("years and states are normalised", () => {
  assert.equal(fyOf("2014-01-01"), "2014-15");
  assert.equal(fyOf("2020-01-01"), "2020-21");
  assert.equal(normaliseState("Pondicherry"), "Puducherry");
  assert.equal(normaliseState("Not Mentioned"), STATE_NOT_MENTIONED);
  assert.equal(normaliseState("All India"), ALL_INDIA);
});

const HEADER = "id,year,state_name,development_sector,company_name,cin,amount_spent_in_lakhs";
const csv = (...rows: string[]) => [HEADER, ...rows].join("\n");

test("importCsr sums projects per company × year × cause × state and keeps the latest name", () => {
  const { data, report } = importCsr(csv(
    '1,2018-01-01,Maharashtra,Education,Acme Ltd,L1,10',
    '2,2018-01-01,Maharashtra,Special Education,Acme Ltd,L1,5.5',   // same cause → same row
    '3,2019-01-01,Pondicherry,Health Care,Acme Limited,L1,2',
    '4,2019-01-01,All India,"Poverty, Eradicating Hunger, Malnutrition",Beta Ltd,L2,0',
    '5,2019-01-01,Gujarat,Education,Beta Ltd,L2,-3',                // negative: skipped
  ), "test");
  assert.equal(report.projectRows, 5);
  assert.equal(report.skipped.length, 1);
  assert.deepEqual(data.years, ["2018-19", "2019-20"]);
  assert.deepEqual(data.companies, [{ cin: "L1", name: "Acme Limited" }, { cin: "L2", name: "Beta Ltd" }]);
  const named = data.rows.map(([co, y, c, s, p, amt]) => [data.companies[co].cin, data.years[y], data.causes[c], data.states[s], p, amt]);
  assert.deepEqual(named, [
    ["L1", "2018-19", "education", "Maharashtra", 2, 15.5],
    ["L1", "2019-20", "health", "Puducherry", 1, 2],
    ["L2", "2019-20", "poverty_nutrition", "All India", 1, 0],
  ]);
});

test("importCsr refuses a file without the needed columns", () => {
  assert.throws(() => importCsr("id,year\n1,2018-01-01", "test"), /missing the column/);
});

// ---- step 2: fit score ----
import { rankFunders, formatLakh } from "../src/lib/csr/match.ts";

const Y = ["2018-19", "2019-20"];
// companies: 0 Focused (education, Maharashtra, every year), 1 Big (mostly health, some education
// in Gujarat), 2 National (education, All India only), 3 Fund (only government funds).
const DATA = {
  source: "test",
  years: Y,
  causes: ["education", "govt_fund", "health"],
  states: ["All India", "Gujarat", "Maharashtra"],
  companies: [{ cin: "C0", name: "Focused" }, { cin: "C1", name: "Big" }, { cin: "C2", name: "National" }, { cin: "C3", name: "Fund" }],
  rows: [
    [0, 0, 0, 2, 2, 40], [0, 1, 0, 2, 2, 60],
    [1, 0, 2, 1, 10, 5000], [1, 1, 0, 1, 1, 100],
    [2, 0, 0, 0, 1, 80], [2, 1, 0, 0, 1, 80],
    [3, 0, 1, 0, 1, 900],
  ] as [number, number, number, number, number, number][],
};

test("rankFunders: a focused local funder beats a big funder of other causes and a national one", () => {
  const r = rankFunders(DATA, { causes: ["education"], states: ["Maharashtra"] });
  assert.deepEqual(r.map((m) => m.name), ["Focused", "National", "Big"]);
  assert.ok(!r.some((m) => m.name === "Fund"), "government funds are never matched");
  const focused = r[0].signals;
  assert.equal(focused.find((s) => s.id === "focus")!.score, 1);
  assert.equal(focused.find((s) => s.id === "location")!.score, 1);
  assert.equal(focused.find((s) => s.id === "consistency")!.score, 1);
  assert.equal(r[1].signals.find((s) => s.id === "location")!.score, 0.5, "All India counts half");
  assert.match(r[0].signals.find((s) => s.id === "consistency")!.reason, /2 of 2 years; last gave to them in FY 2019-20/);
});

test("rankFunders: only the years asked for are used (the evaluation's training window)", () => {
  const r = rankFunders(DATA, { causes: ["education"], states: ["Gujarat"], years: ["2018-19"] });
  assert.ok(!r.some((m) => m.name === "Big"), "Big funded education only in 2019-20");
  assert.equal(r.find((m) => m.name === "Focused")!.signals.find((s) => s.id === "consistency")!.score, 0);
});

test("rankFunders: project size counts only when an amount is given", () => {
  const without = rankFunders(DATA, { causes: ["education"], states: ["Maharashtra"] });
  assert.ok(!without[0].signals.some((s) => s.id === "size"));
  const near = rankFunders(DATA, { causes: ["education"], states: ["Maharashtra"], askLakh: 25 })[0];
  assert.equal(near.signals.find((s) => s.id === "size")!.score, 1); // its average project is ₹25 lakh
  const far = rankFunders(DATA, { causes: ["education"], states: ["Maharashtra"], askLakh: 250 })[0];
  assert.equal(far.signals.find((s) => s.id === "size")!.score, 0); // 10× off
});

test("formatLakh", () => {
  assert.equal(formatLakh(25), "₹25 lakh");
  assert.equal(formatLakh(340), "₹3.4 cr");
  assert.equal(formatLakh(150000), "₹1,500 cr");
});

// ---- step 3: history test ----
import { evaluate, buildQueries, summarise } from "../src/lib/csr/evaluate.ts";

test("evaluate refuses overlapping training and test years", () => {
  assert.throws(() => evaluate(DATA, { trainYears: Y, testYears: ["2019-20"], causes: ["education"], minRelevant: 1 }), /overlap/);
});

test("evaluate: right answers come from the test years only, and methods see only the training years", () => {
  // Test year 2019-20: education funders in Maharashtra = Focused; in Gujarat = Big. All India is never a query.
  const qs = buildQueries(DATA, ["education", "health"], ["2019-20"], 1);
  assert.deepEqual(qs.map((q) => `${q.cause}|${q.state}|${[...q.relevant].join()}`), ["education|Gujarat|C1", "education|Maharashtra|C0"]);
  const r = evaluate(DATA, { trainYears: ["2018-19"], testYears: ["2019-20"], causes: ["education"], minRelevant: 1 });
  const mh = r.queries.find((q) => q.state === "Maharashtra")!;
  assert.equal(mh.hits.fit, 1);
  assert.equal(mh.hits.past_cause_state, 1);
  assert.equal(mh.hits.largest, 1); // only 4 companies, so all are in the top 10
  // Big gave nothing to education before 2019-20, so the history-based methods can't find it.
  const gj = r.queries.find((q) => q.state === "Gujarat")!;
  assert.equal(gj.hits.fit, 0);
  assert.equal(gj.hits.past_cause_state, 0);
  assert.equal(r.pool, 4);
  assert.equal(gj.hits.random, 10 / 4); // expected value: 10 picks, 1 of 4 is right
  const s = summarise(r).find((m) => m.method === "fit")!;
  assert.equal(s.precision, (1 / 10 + 0) / 2);
});

// ---- step 4: page helpers ----
import { causesForSector } from "../src/lib/csr/causes.ts";

test("causesForSector pre-selects causes from the profile's free-text sector", () => {
  assert.deepEqual(causesForSector("Education"), ["education"]);
  assert.deepEqual(causesForSector("Women's health"), ["health", "women_gender"]);
  assert.deepEqual(causesForSector("Startup incubation"), ["tech_incubators"]); // "art" inside "Startup" is not culture
  assert.deepEqual(causesForSector("Manufacturing"), []);
});

test("rankFunders: localSpendLakh leaves out All-India projects", () => {
  const r = rankFunders(DATA, { causes: ["education"], states: ["Maharashtra"] });
  assert.equal(r.find((m) => m.name === "National")!.localSpendLakh, 0);
  assert.equal(r.find((m) => m.name === "National")!.matchedSpendLakh, 160);
  assert.equal(r.find((m) => m.name === "Focused")!.localSpendLakh, 100);
});
