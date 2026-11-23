/**
 * Module B pipeline: guideline PDFs -> rules -> scores against the student's gold rules.
 *
 *   npm run guidelines -- extract                  all PDFs in data/guidelines/, all methods
 *   npm run guidelines -- extract --only pmegp     one scheme
 *   npm run guidelines -- extract --methods regex  only some methods (regex,llm_free,llm_fixed)
 *   npm run guidelines -- eval                     score extracted/ against gold/
 *
 * Files (scheme id = PDF base name, e.g. data/guidelines/pmegp.pdf -> "pmegp"):
 *   text/<id>.json                 page texts read from the PDF (cached)
 *   extracted/<id>.<method>.json   rules from each method, plus what the checks rejected
 *   gold/<id>.json                 hand-written correct rules (the student writes these)
 *   results/summary.md, results/per-scheme.csv
 *
 * Methods: regex (Baseline 1), llm_free (Baseline 2), llm_fixed (Proposed: fixed format plus
 * grounding check). llm_fixed_unchecked is the same LLM reply before the checks, so the
 * effect of the checks can be measured on its own.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { screenRules, findEligibilitySections } from "../src/lib/guidelines/text.ts";
import { extractRulesRegex } from "../src/lib/guidelines/baseline-regex.ts";
import { fixedPrompt, freePrompt, parseRulesJson } from "../src/lib/guidelines/prompt.ts";
import { isJudgement, validateRule, type ExtractedRule, type SchemeRules } from "../src/lib/guidelines/schema.ts";
import { scoreScheme, aggregate, type SchemeScore } from "../src/lib/guidelines/score.ts";

const DIR = "data/guidelines";
const METHODS = ["regex", "llm_free", "llm_fixed"] as const;
const SCORED = ["regex", "llm_free", "llm_fixed_unchecked", "llm_fixed"];

const args = process.argv.slice(2);
const opt = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const readJson = <T>(f: string): T => JSON.parse(readFileSync(f, "utf8"));
const writeJson = (f: string, v: unknown) => writeFileSync(f, JSON.stringify(v, null, 2) + "\n");

async function pdfPages(file: string): Promise<string[]> {
  const pdf = await getDocument({ data: new Uint8Array(readFileSync(file)), useSystemFonts: true }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const content = await (await pdf.getPage(i)).getTextContent();
    pages.push(content.items.map(it => ("str" in it ? it.str + (it.hasEOL ? "\n" : "") : "")).join(""));
  }
  return pages;
}

async function loadText(id: string): Promise<{ pages: string[]; scanned: boolean }> {
  const cache = `${DIR}/text/${id}.json`;
  if (existsSync(cache)) return readJson(cache);
  const pages = await pdfPages(`${DIR}/${id}.pdf`);
  const chars = pages.join("").replace(/\s/g, "").length;
  const t = { pages, scanned: chars < 200 * pages.length / 4 }; // almost no text layer
  writeJson(cache, t);
  return t;
}

async function extract() {
  for (const d of ["text", "extracted"]) mkdirSync(`${DIR}/${d}`, { recursive: true });
  const methods = (opt("methods")?.split(",") ?? [...METHODS]) as (typeof METHODS)[number][];
  const ids = readdirSync(DIR).filter(f => f.toLowerCase().endsWith(".pdf")).map(f => f.slice(0, -4)).filter(id => !opt("only") || id === opt("only"));
  if (!ids.length) return console.log(`No PDFs in ${DIR}/. See ${DIR}/README.md.`);

  let callLlm: ((prompt: string) => Promise<string>) | null = null;
  if (methods.some(m => m.startsWith("llm"))) {
    try { callLlm = (await import("../src/lib/guidelines/llm.ts")).callLlm; }
    catch (e) { console.log(`LLM methods skipped: ${(e as Error).message}`); }
  }

  for (const id of ids) {
    const { pages, scanned } = await loadText(id);
    if (scanned) { console.log(`${id}: no text layer (scanned PDF). Run it through OCR first; skipped.`); continue; }
    const section = findEligibilitySections(pages.join("\n"));
    const save = (method: string, rules: ExtractedRule[], extra: object = {}) =>
      writeJson(`${DIR}/extracted/${id}.${method}.json`, { scheme: id, source: `${id}.pdf`, method, sectionFound: section.found, rules, ...extra });

    if (methods.includes("regex")) save("regex", extractRulesRegex(section.text));
    if (!callLlm) { console.log(`${id}: regex done`); continue; }

    if (methods.includes("llm_free")) {
      const raw = parseRulesJson(await callLlm(freePrompt(id, section.text)));
      const diag = screenRules(raw, pages, { schema: true, grounding: true });
      save("llm_free", raw as ExtractedRule[], { wouldFailChecks: diag.rejected.length });
    }
    if (methods.includes("llm_fixed")) {
      const raw = parseRulesJson(await callLlm(fixedPrompt(id, section.text)));
      const s = screenRules(raw, pages, { schema: true, grounding: true });
      save("llm_fixed_unchecked", raw as ExtractedRule[]);
      save("llm_fixed", s.accepted, {
        rejected: s.rejected,
        rejectedByGrounding: s.rejected.filter(r => r.reasons.some(x => x.includes("grounding"))).length,
        rejectedBySchema: s.rejected.filter(r => r.reasons.some(x => !x.includes("grounding"))).length
      });
    }
    console.log(`${id}: ${methods.join(", ")} done`);
  }
}

function evaluate() {
  mkdirSync(`${DIR}/results`, { recursive: true });
  const golds = existsSync(`${DIR}/gold`) ? readdirSync(`${DIR}/gold`).filter(f => f.endsWith(".json") && !f.startsWith("_")) : [];
  if (!golds.length) return console.log(`No gold files in ${DIR}/gold/ yet (files starting with "_" are examples and are skipped).`);

  const csv = ["scheme,method,rule_tp,rule_fp,rule_fn,field_tp,field_fp,field_fn,exact,judgement_pred,judgement_gold,rejected_by_grounding"];
  const md = ["# Module B results: guideline PDF to rules", "", `Generated ${new Date().toISOString().slice(0, 10)} from ${golds.length} gold files. Micro-averaged over schemes.`, "",
    "| Method | Schemes | Rule P | Rule R | Rule F1 | Field P | Field R | Exact match | Judgement share | Rejected by grounding |", "|---|---|---|---|---|---|---|---|---|---|"];
  const errors: string[] = [];

  let goldProblems = 0;
  for (const g of golds) {
    let gold: SchemeRules;
    try { gold = readJson<SchemeRules>(`${DIR}/gold/${g}`); } catch (e) { console.log(`gold/${g}: not valid JSON (${(e as Error).message})`); goldProblems++; continue; }
    (gold.rules ?? []).forEach((r, i) => {
      const errs = validateRule(r);
      if (errs.length) { console.log(`gold/${g} rule ${i + 1}: ${errs.join("; ")}`); goldProblems++; }
    });
  }
  if (goldProblems) return console.log(`Fix the ${goldProblems} problem(s) above in the gold files, then run eval again.`);

  for (const method of SCORED) {
    const scores: SchemeScore[] = [];
    let judgement = 0, total = 0, grounded = 0;
    for (const g of golds) {
      const id = g.slice(0, -5);
      const f = `${DIR}/extracted/${id}.${method}.json`;
      if (!existsSync(f)) continue;
      const gold = readJson<SchemeRules>(`${DIR}/gold/${g}`);
      const out = readJson<SchemeRules & { rejectedByGrounding?: number }>(f);
      const s = scoreScheme(out.rules, gold.rules);
      scores.push(s);
      judgement += out.rules.filter(isJudgement).length;
      total += out.rules.length;
      grounded += out.rejectedByGrounding ?? 0;
      csv.push([id, method, s.rule.tp, s.rule.fp, s.rule.fn, s.field.tp, s.field.fp, s.field.fn, s.exact, s.judgement.predicted, s.judgement.gold, out.rejectedByGrounding ?? ""].join(","));
      if (method === "llm_fixed" && (s.wrongRules.length || s.missedRules.length)) {
        errors.push(`- **${id}**: wrong ${s.wrongRules.map(k => `\`${k}\``).join(", ") || "–"}; missed ${s.missedRules.map(k => `\`${k}\``).join(", ") || "–"}`);
      }
    }
    if (!scores.length) continue;
    const a = aggregate(scores);
    const p = (x: number) => `${(100 * x).toFixed(1)}%`;
    md.push(`| ${method} | ${a.schemes} | ${p(a.rule.precision)} | ${p(a.rule.recall)} | ${p(a.rule.f1)} | ${p(a.field.precision)} | ${p(a.field.recall)} | ${p(a.exactShare)} | ${total ? p(judgement / total) : "–"} | ${method === "llm_fixed" ? grounded : "–"} |`);
  }
  md.push("", "Rule = field, operator and value all match the gold rule. Field = the right profile field was used. " +
    "Judgement share = share of output items marked needs_human_judgement.", "", "## Errors of the proposed method (llm_fixed)", "", ...(errors.length ? errors : ["None."]));
  writeFileSync(`${DIR}/results/summary.md`, md.join("\n") + "\n");
  writeFileSync(`${DIR}/results/per-scheme.csv`, csv.join("\n") + "\n");
  console.log(md.join("\n"));
}

const cmd = args[0];
if (cmd === "extract") extract().catch(e => { console.error(e); process.exit(1); });
else if (cmd === "eval") evaluate();
else console.log("Usage: npm run guidelines -- extract [--only <id>] [--methods regex,llm_free,llm_fixed] | eval");
