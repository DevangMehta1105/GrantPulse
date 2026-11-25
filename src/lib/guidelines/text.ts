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
const BULLET = String.raw`(?:[•●▪■➢✓✔·*--]\s*)?`;
const NUMBERING = String.raw`(?:\d+(?:\.\d+)*\.?|[ivx]+[.)]|[a-z][.)]|\(\w+\))`;
const STARTS_WITH_KEYWORD = new RegExp(String.raw`^\s*${BULLET}${NUMBERING}?\s*(eligibility(?: criteria| conditions| norms)?|who (?:can|is eligible to) apply|eligible (?:entities|beneficiaries|applicants|organi[sz]ations|institutions)|documents? required|required documents|list of documents|documents to be (?:submitted|uploaded)|(?:conditions|criteria) for (?:eligibility|assistance|selection)|qualifying criteria|target beneficiaries)\b`, "i");
// A numbered line that mentions eligibility anywhere: "3.2. Other Key Stakeholders and their
// Eligibility Criteria", "F. Implementing Agencies and Eligibility Criteria", "2. Scope and
// Eligibility". "eligib\w*" also catches the misspelling "ELIGIBLITY" seen in one PDF.
const NUMBERED_MENTIONS_ELIGIBILITY = new RegExp(String.raw`^\s*${BULLET}${NUMBERING}\s+.{0,80}\beligib\w*`, "i");
// A short numbered heading naming the agency that applies: "4.4 Implementing Agency (IA)".
const NUMBERED_AGENCY_HEADING = new RegExp(String.raw`^\s*${NUMBERING}\s+(?:\w+\s+){0,2}implementing agenc(?:y|ies)\b[^.]{0,20}$`, "i");
// A table-of-contents entry: ends in a page number or has dot leaders ("2.4. Eligibility 5").
const TOC_LINE = /(?:\s\d{1,3}|\.{4,}\s*\d{0,3})\s*$/;

/** Does this line start an eligibility-type section? (Table-of-contents lines don't.) */
export function isEligibilityHeading(line: string): boolean {
  if (line.length > 140 || TOC_LINE.test(line)) return false;
  return STARTS_WITH_KEYWORD.test(line) || NUMBERED_MENTIONS_ELIGIBILITY.test(line) || NUMBERED_AGENCY_HEADING.test(line);
}

/**
 * Does this line look like some other heading, ending the current section? Only short
 * arabic-numbered titles ("6. Funding Pattern") and ALL-CAPS lines count: roman and letter items
 * ("iii) The Institute should have been ...") are list items inside a section far more often.
 */
export function isOtherHeading(line: string): boolean {
  const m = /^\s*\d+(?:\.\d+)*\.?\s+([A-Z][A-Za-z ,&/()'-]{2,70}?):?\s*$/.exec(line);
  if (m) {
    const title = m[1].trim();
    return title.split(/\s+/).length <= 8 && !/\b(?:the|of|for|and|to|a|an|in|with|by|or)$/i.test(title);
  }
  return /^\s*[A-Z][A-Z ,&/()-]{4,60}:?\s*$/.test(line);
}

/**
 * Text of the sections headed "Eligibility", "Who can apply", "Documents required" and similar.
 * A section runs until the next line that looks like a different heading (max 60 lines).
 * Falls back to the whole text if no such heading is found.
 */
export function findEligibilitySections(text: string): { text: string; found: boolean } {
  const lines = text.split(/\r?\n/);
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!isEligibilityHeading(lines[i])) continue;
    out.push(lines[i]);
    let j = i + 1;
    for (; j < lines.length && j - i <= 60; j++) {
      if (isEligibilityHeading(lines[j])) break;
      if (isOtherHeading(lines[j]) && j - i > 2) break;
      out.push(lines[j]);
    }
    out.push("");
    i = j - 1;
  }
  return out.length ? { text: out.join("\n").trim(), found: true } : { text, found: false };
}

/** Below this many characters (about 8 dense pages) the whole document is the extraction input. */
export const SHORT_DOC_CHARS = 30_000;

export type InputMode = "whole_short" | "sections" | "whole_no_heading";

/**
 * The text every extraction method receives. Short documents go in whole: their criteria are
 * often spread over several pages, and there is nothing to save by cutting them. Long documents
 * are cut to their eligibility sections, or go in whole if no such heading is found.
 */
export function extractionInput(pages: string[]): { text: string; mode: InputMode } {
  const text = pages.join("\n");
  if (text.length <= SHORT_DOC_CHARS) return { text, mode: "whole_short" };
  const s = findEligibilitySections(text);
  return { text: s.text, mode: s.found ? "sections" : "whole_no_heading" };
}

/** Splits text into sentences (also on list items), for the regex baseline. */
export function sentences(text: string): string[] {
  return text
    .replace(/(\w)-\s*\n\s*(\w)/g, "$1$2")
    .split(/(?<!\b(?:rs|no|nos|i\.e|e\.g|viz|govt|dept|sr|vs|etc|para|cl)\.)(?<=[.;:])\s+|\n\s*(?=(?:\(?[a-z0-9ivx]{1,4}[.)]|[•\-–*])\s)|\n{2,}/i)
    .map(s => s.replace(/\s+/g, " ").trim())
    .filter(s => s.split(" ").length >= MIN_QUOTE_WORDS);
}
