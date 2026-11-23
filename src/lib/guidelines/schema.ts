/**
 * Module B: the FIXED output format for rules extracted from scheme guideline PDFs.
 *
 * The same format is used for (a) the student's hand-written gold rules in data/guidelines/gold/,
 * (b) the output of every extraction method, and (c) rules approved into the catalog.
 * A rule may only use a profile field listed in PROFILE_FIELDS, so it can run on the AST engine.
 * Anything a machine can't check ("viable project", "applicant aged 18+" when age isn't in the
 * profile) is recorded as `needs_human_judgement` instead of being forced into a rule.
 *
 * No imports, so `node --test` can run it directly.
 */

export type RuleOperator = "GTE" | "LTE" | "EQUALS" | "IN" | "CONTAINS";

export const ENTITY_TYPES = ["Private Limited", "LLP", "Trust", "Society", "Section 8", "Proprietorship", "Partnership"];
export const UDYAM_TIERS = ["Micro", "Small", "Medium", "None"];

interface FieldSpec {
  type: "number" | "boolean" | "enum" | "text";
  operators: RuleOperator[];
  values?: string[]; // allowed values for enums
  meaning: string; // shown to the LLM and in the gold-writing guide
}

const flag = (meaning: string): FieldSpec => ({ type: "boolean", operators: ["EQUALS"], meaning });

/** The only fields a rule may use. Mirrors `Organization` in src/lib/types.ts. */
export const PROFILE_FIELDS: Record<string, FieldSpec> = {
  entityType: { type: "enum", operators: ["IN", "EQUALS"], values: ENTITY_TYPES, meaning: "Legal form of the applicant" },
  udyamTier: { type: "enum", operators: ["IN", "EQUALS"], values: UDYAM_TIERS, meaning: "MSME category under Udyam (Micro/Small/Medium)" },
  turnoverInr: { type: "number", operators: ["GTE", "LTE"], meaning: "Annual turnover in rupees (1 lakh = 100000, 1 crore = 10000000)" },
  yearsOfOperation: { type: "number", operators: ["GTE", "LTE"], meaning: "Years since the organisation was registered / started operating" },
  state: { type: "text", operators: ["IN", "EQUALS"], meaning: "Indian state or UT of the registered office (full name, e.g. \"Maharashtra\")" },
  sector: { type: "text", operators: ["CONTAINS", "EQUALS", "IN"], meaning: "Sector of activity, free text (e.g. \"manufacturing\", \"education\")" },
  "complianceFlags.hasGstin": flag("Holds GST registration"),
  "complianceFlags.hasPan": flag("Holds a PAN"),
  "complianceFlags.hasUdyam": flag("Holds Udyam (MSME) registration"),
  "complianceFlags.has12A": flag("Holds 12A / 12AB income-tax registration"),
  "complianceFlags.has80G": flag("Holds 80G approval"),
  "complianceFlags.hasNgoDarpan": flag("Registered on NITI Aayog NGO Darpan"),
  "complianceFlags.hasFcra": flag("Holds FCRA registration"),
  "complianceFlags.hasCsr1": flag("Registered with MCA via Form CSR-1"),
  "complianceFlags.isWomanLed": flag("Owned / led by a woman (only when it is a REQUIREMENT, not a preference)"),
  "complianceFlags.isScStLed": flag("Owned / led by an SC/ST person (only when it is a REQUIREMENT)"),
  "complianceFlags.isGreenfield": flag("A new (greenfield) project or enterprise")
};

/** One extracted (or gold) criterion. Exactly one of the two shapes. */
export type ExtractedRule =
  | { field: string; operator: RuleOperator; value: string | number | boolean | string[]; quote: string; page?: number; description?: string }
  | { needs_human_judgement: true; quote: string; page?: number; description?: string };

export interface SchemeRules {
  scheme: string; // short id, e.g. "pmegp" (same as the PDF file's base name)
  source?: string; // PDF file name in data/guidelines/
  method?: string; // gold | regex | llm_free | llm_fixed
  rules: ExtractedRule[];
}

export const isJudgement = (r: ExtractedRule): r is Extract<ExtractedRule, { needs_human_judgement: true }> =>
  "needs_human_judgement" in r && r.needs_human_judgement === true;

/** Checks one rule against the fixed format. Returns the problems (empty = valid). */
export function validateRule(r: unknown): string[] {
  if (!r || typeof r !== "object") return ["not an object"];
  const o = r as Record<string, unknown>;
  const errs: string[] = [];
  if (typeof o.quote !== "string" || !o.quote.trim()) errs.push("missing quote");
  if (o.needs_human_judgement === true) return errs;

  const spec = PROFILE_FIELDS[o.field as string];
  if (!spec) return [...errs, `unknown field "${String(o.field)}"`];
  if (!spec.operators.includes(o.operator as RuleOperator)) errs.push(`operator ${String(o.operator)} not allowed for ${o.field}`);
  const v = o.value;
  const list = Array.isArray(v) ? v : [v];
  if (o.operator === "IN" && !Array.isArray(v)) errs.push("IN needs a list value");
  if (o.operator !== "IN" && Array.isArray(v)) errs.push(`${String(o.operator)} needs a single value`);
  if (spec.type === "number" && typeof v !== "number") errs.push(`${o.field} needs a number`);
  if (spec.type === "boolean" && typeof v !== "boolean") errs.push(`${o.field} needs true/false`);
  if (spec.type === "enum" && !list.every(x => spec.values!.includes(x as string))) errs.push(`${o.field} values must be from: ${spec.values!.join(", ")}`);
  if (spec.type === "text" && !list.every(x => typeof x === "string" && x.trim())) errs.push(`${o.field} needs text`);
  return errs;
}

/** Canonical key used to compare rules: field|operator|value (lists sorted, text lower-cased). */
export function ruleKey(r: ExtractedRule): string {
  if (isJudgement(r)) return "judgement";
  const norm = (x: unknown) => (typeof x === "string" ? x.trim().toLowerCase() : String(x));
  const v = Array.isArray(r.value) ? r.value.map(norm).sort().join(";") : norm(r.value);
  return `${r.field}|${r.operator}|${v}`;
}

/** Field list as text, for the LLM prompt and the gold-writing guide. */
export function describeFields(): string {
  return Object.entries(PROFILE_FIELDS).map(([k, s]) =>
    `- ${k} (${s.type}; operators ${s.operators.join("/")}${s.values ? `; values ${s.values.join(", ")}` : ""}): ${s.meaning}`
  ).join("\n");
}
