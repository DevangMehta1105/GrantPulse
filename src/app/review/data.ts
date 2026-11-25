/**
 * Server-only file access for the review screen: extracted rules, page texts and sources.csv in
 * data/guidelines/, and the reviewed rules in src/data/reviewed-rules.json.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { ExtractedRule } from "@/lib/guidelines/schema";
import type { ReviewedRulesFile, ReviewedScheme } from "@/lib/guidelines/review";

export const GUIDELINES_DIR = path.join(process.cwd(), "data", "guidelines");
export const REVIEWED_FILE = path.join(process.cwd(), "src", "data", "reviewed-rules.json");
/** The method whose output is reviewed: the proposed one (fixed format + grounding check). */
export const REVIEW_METHOD = "llm_fixed";

export interface SourceRow { scheme_id: string; scheme_name: string; url: string; downloaded_on: string; ministry: string; notes: string }

export interface ReviewCandidate {
  scheme: string;
  title: string;
  ministry: string;
  sourceUrl?: string;
  pdf: string;
  /** null when made by an older section finder (re-run the extraction). */
  inputMode: string | null;
  rules: ExtractedRule[];
  rejected: { rule: unknown; reasons: string[] }[];
  reviewed?: ReviewedScheme;
}

/** Minimal CSV reader: quoted fields, doubled quotes inside them, no newlines inside fields. */
function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

export function loadSources(): Record<string, SourceRow> {
  const f = path.join(GUIDELINES_DIR, "sources.csv");
  if (!existsSync(f)) return {};
  const [head, ...rows] = readFileSync(f, "utf8").split(/\r?\n/).filter(l => l.trim());
  const cols = parseCsvLine(head);
  const out: Record<string, SourceRow> = {};
  for (const r of rows) {
    const cells = parseCsvLine(r);
    const row = Object.fromEntries(cols.map((c, i) => [c, cells[i] ?? ""])) as unknown as SourceRow;
    out[row.scheme_id] = row;
  }
  return out;
}

export function loadPages(scheme: string): string[] | null {
  const f = path.join(GUIDELINES_DIR, "text", `${scheme}.json`);
  if (!existsSync(f)) return null;
  return (JSON.parse(readFileSync(f, "utf8")) as { pages: string[] }).pages;
}

export function loadReviewed(): ReviewedRulesFile {
  if (!existsSync(REVIEWED_FILE)) return { version: 1, schemes: {} };
  return JSON.parse(readFileSync(REVIEWED_FILE, "utf8"));
}

export function loadCandidates(): ReviewCandidate[] {
  const dir = path.join(GUIDELINES_DIR, "extracted");
  if (!existsSync(dir)) return [];
  const sources = loadSources();
  const reviewed = loadReviewed();
  const suffix = `.${REVIEW_METHOD}.json`;
  return readdirSync(dir)
    .filter(f => f.endsWith(suffix))
    .map(f => {
      const scheme = f.slice(0, -suffix.length);
      const out = JSON.parse(readFileSync(path.join(dir, f), "utf8"));
      const src = sources[scheme];
      return {
        scheme,
        title: src?.scheme_name || scheme,
        ministry: src?.ministry || "Not stated",
        sourceUrl: src?.url || undefined,
        pdf: `${scheme}.pdf`,
        inputMode: out.inputMode ?? null,
        rules: out.rules ?? [],
        rejected: out.rejected ?? [],
        reviewed: reviewed.schemes[scheme]
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}
