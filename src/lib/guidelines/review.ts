/**
 * Module B review step: a person approves, edits or rejects each extracted rule before it goes
 * into the catalog. Shared by the review screen, the save action, the catalog and the tests.
 *
 * Editing may change the field, operator and value, never the quote: the quote is what ties the
 * rule to the PDF, and it is grounding-checked again when the review is saved.
 * No imports outside this folder (types only), so `node --test` can run it directly.
 */
import type { AstConditionNode, AstGroupNode, GrantType } from "../types.ts";
import { PROFILE_FIELDS, isJudgement, validateRule, type ExtractedRule } from "./schema.ts";
import { findQuote } from "./text.ts";

export type Decision = "approved" | "edited" | "rejected";

export interface ReviewedItem {
  decision: Decision;
  rule: ExtractedRule; // the rule as it goes into the catalog (after any edit)
  original?: ExtractedRule; // the extracted rule, kept when it was edited
}

export interface ReviewedScheme {
  scheme: string; // id = PDF base name
  title: string;
  ministry: string;
  pdf: string;
  sourceUrl?: string;
  grantType: GrantType;
  method: string; // extraction method the rules came from
  reviewedOn: string; // ISO date
  reviewer: string;
  items: ReviewedItem[];
}

export interface ReviewedRulesFile {
  version: 1;
  schemes: Record<string, ReviewedScheme>;
}

export const GRANT_TYPES: GrantType[] = ["Subsidy", "Reimbursement", "Equity-free Grant", "Concessional Loan", "CSR Grant"];

function formatInr(n: number): string {
  if (n >= 1e7) return `₹${+(n / 1e7).toFixed(2)} crore`;
  if (n >= 1e5) return `₹${+(n / 1e5).toFixed(2)} lakh`;
  return `₹${n.toLocaleString("en-IN")}`;
}

const list = (v: unknown) => (Array.isArray(v) ? v.join(", ") : String(v));

/** Plain-English wording of a rule, used as the AST description and on screen. */
export function describeRule(r: ExtractedRule): string {
  if (isJudgement(r)) return r.description?.trim() || "Needs a person's judgement";
  const { field, operator: op, value: v } = r;
  const oneOf = op === "IN";
  switch (field) {
    case "entityType": return oneOf ? `Applicant must be one of: ${list(v)}` : `Applicant must be a ${v}`;
    case "udyamTier": return oneOf ? `Udyam category must be one of: ${list(v)}` : `Udyam category must be ${v}`;
    case "turnoverInr": return `Annual turnover ${op === "GTE" ? "at least" : "at most"} ${formatInr(Number(v))}`;
    case "yearsOfOperation": return `${op === "GTE" ? "At least" : "At most"} ${v} year${v === 1 ? "" : "s"} since registration or start of operations`;
    case "state": return oneOf ? `Registered office in one of: ${list(v)}` : `Registered office in ${v}`;
    case "sector": return op === "CONTAINS" ? `Sector includes "${v}"` : oneOf ? `Sector is one of: ${list(v)}` : `Sector is "${v}"`;
  }
  const meaning = PROFILE_FIELDS[field]?.meaning.replace(/\s*\(.*\)$/, "") ?? field;
  return v === false ? `Must not meet: ${meaning.toLowerCase()}` : meaning;
}

/**
 * Checks a review before it is saved. Every kept rule must follow the fixed format, an edited
 * rule must keep its original quote, and every quote must still be found in the PDF text.
 */
export function validateReview(items: ReviewedItem[], pages: string[]): string[] {
  const errs: string[] = [];
  items.forEach((it, i) => {
    const n = `Item ${i + 1}`;
    if (!["approved", "edited", "rejected"].includes(it.decision)) errs.push(`${n}: no decision`);
    if (it.decision === "rejected") return;
    errs.push(...validateRule(it.rule).map(e => `${n}: ${e}`));
    if (it.decision === "edited" && it.original && it.original.quote !== it.rule.quote) errs.push(`${n}: the quote can't be edited`);
    if (findQuote(it.rule.quote, pages) === null) errs.push(`${n}: quote not found in the PDF text`);
  });
  return errs;
}

/** The approved rules as an AND group for the AST engine, each carrying its source sentence. Null if none. */
export function reviewedAst(s: ReviewedScheme): AstGroupNode | null {
  const children: AstConditionNode[] = s.items
    .filter(it => it.decision !== "rejected" && !isJudgement(it.rule))
    .map(it => {
      const r = it.rule as Extract<ExtractedRule, { field: string }>;
      return {
        field: r.field,
        operator: r.operator,
        value: r.value,
        description: describeRule(r),
        source: {
          quote: r.quote,
          ...(r.page ? { page: r.page } : {}),
          pdf: s.pdf,
          ...(s.sourceUrl ? { sourceUrl: s.sourceUrl } : {}),
          review: it.decision as "approved" | "edited",
          reviewedOn: s.reviewedOn
        }
      };
    });
  return children.length ? { operator: "AND", description: `Rules from the ${s.title} guidelines (reviewed)`, children } : null;
}

/** Criteria kept for a person to judge: shown on the scheme page, not evaluated. */
export function manualChecks(s: ReviewedScheme) {
  return s.items
    .filter(it => it.decision !== "rejected" && isJudgement(it.rule))
    .map(({ rule: r }) => ({ quote: r.quote, ...(r.page ? { page: r.page } : {}), ...(r.description ? { description: r.description } : {}) }));
}

const FLAG_DOCS: Record<string, string> = {
  "complianceFlags.hasGstin": "gst", "complianceFlags.hasUdyam": "udyam", "complianceFlags.has12A": "12a",
  "complianceFlags.has80G": "80g", "complianceFlags.hasCsr1": "csr-1", "complianceFlags.hasNgoDarpan": "darpan",
  "complianceFlags.hasFcra": "fcra"
};

/** Document keywords implied by the approved registration rules (fed to the document checklist). */
export function documentKeywords(s: ReviewedScheme): string[] {
  return s.items
    .filter(it => it.decision !== "rejected" && !isJudgement(it.rule) && it.rule.value === true)
    .map(it => FLAG_DOCS[(it.rule as { field: string }).field])
    .filter((k): k is string => !!k);
}

/** A link to the official PDF that opens at the quoted page (browsers' PDF viewers honour #page=). */
export function pdfLink(sourceUrl: string | undefined, page?: number): string | undefined {
  if (!sourceUrl) return undefined;
  return page ? `${sourceUrl}#page=${page}` : sourceUrl;
}
