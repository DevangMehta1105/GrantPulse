// Module B library tests. Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateRule, ruleKey, type ExtractedRule } from "../src/lib/guidelines/schema.ts";
import { findQuote, screenRules, findEligibilitySections, normalizeForMatch } from "../src/lib/guidelines/text.ts";
import { extractRulesRegex } from "../src/lib/guidelines/baseline-regex.ts";
import { scoreScheme, aggregate } from "../src/lib/guidelines/score.ts";

// Invented guideline text (not from a real scheme), written to look like a typical PDF.
const PAGES = [
  `1. Introduction
The scheme supports small enterprises in rural areas.
2. Eligibility Criteria
(a) The applicant should be a registered Trust, Society or Section 8 company.
(b) The organisation must have been in existence for at least three years on the date of applica-
tion.
(c) Annual turnover should not exceed Rs. 5 crore in the preceding financial year.`,
  `(d) The organisation must hold valid registration under Section 12A and 80G of the Income Tax Act.
(e) The project should be viable and of benefit to the community.
3. Funding Pattern
Assistance of up to 90% of the project cost.`
];
const TEXT = PAGES.join("\n");

const GOLD: ExtractedRule[] = [
  { field: "entityType", operator: "IN", value: ["Trust", "Society", "Section 8"], quote: "The applicant should be a registered Trust, Society or Section 8 company" },
  { field: "yearsOfOperation", operator: "GTE", value: 3, quote: "in existence for at least three years" },
  { field: "turnoverInr", operator: "LTE", value: 50000000, quote: "Annual turnover should not exceed Rs. 5 crore" },
  { field: "complianceFlags.has12A", operator: "EQUALS", value: true, quote: "registration under Section 12A and 80G" },
  { field: "complianceFlags.has80G", operator: "EQUALS", value: true, quote: "registration under Section 12A and 80G" },
  { needs_human_judgement: true, quote: "The project should be viable and of benefit to the community" }
];

test("validateRule enforces the fixed format", () => {
  for (const r of GOLD) assert.deepEqual(validateRule(r), [], JSON.stringify(r));
  assert.match(validateRule({ field: "applicantAge", operator: "GTE", value: 18, quote: "x y z w" })[0], /unknown field/);
  assert.ok(validateRule({ field: "entityType", operator: "IN", value: ["NGO"], quote: "a b c d" }).length);
  assert.ok(validateRule({ field: "turnoverInr", operator: "LTE", value: "5 crore", quote: "a b c d" }).length);
  assert.ok(validateRule({ field: "entityType", operator: "IN", value: ["Trust"] }).length); // no quote
});

test("ruleKey ignores list order and case", () => {
  assert.equal(
    ruleKey({ field: "entityType", operator: "IN", value: ["Trust", "Society"], quote: "" }),
    ruleKey({ field: "entityType", operator: "IN", value: ["society", "Trust"], quote: "" })
  );
});

test("grounding: exact quotes are found (across line breaks and hyphenation), paraphrases are not", () => {
  assert.equal(findQuote("Annual turnover should not exceed Rs. 5 crore", PAGES), 1);
  assert.equal(findQuote("in existence for at least three years on the date of application", PAGES), 1);
  assert.equal(findQuote("registration under Section 12A and 80G", PAGES), 2);
  assert.equal(findQuote("Turnover must be below five crore rupees", PAGES), null); // paraphrase
  assert.equal(findQuote("Trust", PAGES), null); // too short to prove anything
  assert.equal(normalizeForMatch("Rs. 5 crore’s"), "rs 5 crore s");
});

test("screenRules rejects invented and malformed rules and fills in the page", () => {
  const invented = { field: "complianceFlags.hasFcra", operator: "EQUALS", value: true, quote: "The organisation must hold FCRA registration" };
  const malformed = { field: "budget", operator: "LTE", value: 10, quote: "Annual turnover should not exceed Rs. 5 crore" };
  const r = screenRules([...GOLD, invented, malformed], PAGES, { schema: true, grounding: true });
  assert.equal(r.accepted.length, GOLD.length);
  assert.equal(r.rejected.length, 2);
  assert.equal(r.judgementCount, 1);
  assert.equal((r.accepted[3] as { page?: number }).page, 2);
});

test("findEligibilitySections keeps the eligibility section and drops the rest", () => {
  const s = findEligibilitySections(TEXT);
  assert.ok(s.found);
  assert.match(s.text, /Section 8 company/);
  assert.match(s.text, /80G/);
  assert.doesNotMatch(s.text, /Funding Pattern|rural areas/);
});

test("findEligibilitySections accepts a bullet before the heading (real CGTMSE summary layout)", () => {
  const text = [
    " Scheme Benefits:", " Collateral-free loans up to Rs. 2 crore.",
    " Eligibility:", " MSME must be recognized as per MSME ACT 2006.",
    "Documents Required", " Identity proof"
  ].join("\n");
  const s = findEligibilitySections(text);
  assert.match(s.text, /MSME ACT 2006/);
  assert.doesNotMatch(s.text, /Collateral-free/);
  assert.match(findEligibilitySections("• Who can apply\nTrusts and societies.").text, /Trusts and societies/);
});

test("regex baseline finds the simple rules", () => {
  const keys = extractRulesRegex(TEXT).map(ruleKey);
  for (const k of ["turnoverInr|LTE|50000000", "yearsOfOperation|GTE|3", "complianceFlags.has12A|EQUALS|true", "complianceFlags.has80G|EQUALS|true"]) {
    assert.ok(keys.includes(k), `${k} missing from ${keys.join(", ")}`);
  }
});

test("scoring: precision, recall and exact match", () => {
  const perfect = scoreScheme(GOLD, GOLD);
  assert.ok(perfect.exact);
  assert.deepEqual(perfect.rule, { tp: 5, fp: 0, fn: 0 });
  const partial = scoreScheme([GOLD[0], { ...GOLD[2], value: 10000000 } as ExtractedRule], GOLD);
  assert.deepEqual(partial.rule, { tp: 1, fp: 1, fn: 4 });
  assert.deepEqual(partial.field, { tp: 2, fp: 0, fn: 3 });
  const agg = aggregate([perfect, partial]);
  assert.equal(agg.exactShare, 0.5);
  assert.equal(agg.rule.precision, 6 / 7);
});
