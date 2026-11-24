/**
 * Module B text utilities: normalisation, finding the eligibility sections, and the
 * GROUNDING CHECK (every extracted rule must quote a sentence that really is in the PDF).
 * No imports from outside this folder, so `node --test` can run it directly.
 */
import { isJudgement, validateRule, type ExtractedRule } from "./schema.ts";

/** Lower-case, join words hyphenated across lines, unify quotes/dashes, keep only letters/digits. */
export function normalizeForMatch(s: string): string {
  return s
    .replace(/(\w)-\s*\n\s*(\w)/g, "$1$2")
    .toLowerCase()
    .replace(/[‘’`´]/g, "'")
    .replace(/[^a-z0-9₹%]+/g, " ")
    .trim();
}

export const MIN_QUOTE_WORDS = 4;

/**
 * Is the quote really in the source? Exact match after normalisation, so the model can't
 * paraphrase. Returns the 1-based page number where it was found, or null.
 */
export function findQuote(quote: string, pages: string[]): number | null {
  const q = normalizeForMatch(quote);
  if (q.split(" ").length < MIN_QUOTE_WORDS) return null;
  const normPages = pages.map(normalizeForMatch);
  const i = normPages.findIndex(p => p.includes(q));
  if (i >= 0) return i + 1;
  // A quote that runs across a page break.
  for (let p = 0; p + 1 < normPages.length; p++) if ((normPages[p] + " " + normPages[p + 1]).includes(q)) return p + 1;
  return null;
}

export interface RejectedRule { rule: unknown; reasons: string[] }

/**
 * The checks every LLM output goes through: the fixed format (schema), then grounding.
 * Accepted rules get their `page` filled in from where the quote was found.
 */
export function screenRules(raw: unknown[], pages: string[], opts: { schema: boolean; grounding: boolean }) {
  const accepted: ExtractedRule[] = [];
  const rejected: RejectedRule[] = [];
  for (const r of raw) {
    const reasons = opts.schema ? validateRule(r) : [];
    let page: number | null = null;
    const quote = (r as { quote?: unknown })?.quote;
    if (opts.grounding) {
      page = typeof quote === "string" ? findQuote(quote, pages) : null;
      if (page === null) reasons.push("quote not found in the PDF text (grounding check)");
    }
    if (reasons.length) rejected.push({ rule: r, reasons });
    else accepted.push({ ...(r as ExtractedRule), ...(page ? { page } : {}) });
  }
  return { accepted, rejected, judgementCount: accepted.filter(isJudgement).length };
}

// An optional bullet may precede a heading: •, ●, ▪, ■, ➢, ✓, ·, *, - or a private-use font
// symbol (PDFs often draw bullets as U+F0B7 and similar).
const HEADINGS = /^\s*(?:[•●▪■➢✓✔·*--]\s*)?(?:\d+(?:\.\d+)*\.?|[ivx]+[.)]|[a-z][.)]|\(\w+\))?\s*(eligibility(?: criteria| conditions| norms)?|who (?:can|is eligible to) apply|eligible (?:entities|beneficiaries|applicants|organi[sz]ations|institutions)|documents? required|required documents|(?:conditions|criteria) for (?:eligibility|assistance|selection)|qualifying criteria|target beneficiaries)\b/i;
const ANY_HEADING = /^\s*(?:\d+(?:\.\d+)*\.?|[ivx]+[.)]|[A-Z][.)])\s+[A-Z][A-Za-z ,&/()-]{2,60}:?\s*$|^\s*[A-Z][A-Z ,&/()-]{4,60}:?\s*$/;

/**
 * Text of the sections headed "Eligibility", "Who can apply", "Documents required" and similar.
 * A section runs until the next line that looks like a different heading (max 60 lines).
 * Falls back to the whole text if no such heading is found.
 */
export function findEligibilitySections(text: string): { text: string; found: boolean } {
  const lines = text.split(/\r?\n/);
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!HEADINGS.test(lines[i])) continue;
    out.push(lines[i]);
    let j = i + 1;
    for (; j < lines.length && j - i <= 60; j++) {
      if (HEADINGS.test(lines[j])) break;
      if (ANY_HEADING.test(lines[j]) && j - i > 2) break;
      out.push(lines[j]);
    }
    out.push("");
    i = j - 1;
  }
  return out.length ? { text: out.join("\n").trim(), found: true } : { text, found: false };
}

/** Splits text into sentences (also on list items), for the regex baseline. */
export function sentences(text: string): string[] {
  return text
    .replace(/(\w)-\s*\n\s*(\w)/g, "$1$2")
    .split(/(?<!\b(?:rs|no|nos|i\.e|e\.g|viz|govt|dept|sr|vs|etc|para|cl)\.)(?<=[.;:])\s+|\n\s*(?=(?:\(?[a-z0-9ivx]{1,4}[.)]|[•\-–*])\s)|\n{2,}/i)
    .map(s => s.replace(/\s+/g, " ").trim())
    .filter(s => s.split(" ").length >= MIN_QUOTE_WORDS);
}
