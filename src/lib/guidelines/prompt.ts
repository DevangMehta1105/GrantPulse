/**
 * Module B prompts for the two LLM methods. Provider-independent: they produce plain text,
 * and the reply is parsed with parseRulesJson.
 *  - llm_free  (Baseline 2): asks for eligibility rules as JSON, but gives no field list or format.
 *  - llm_fixed (Proposed):   fixed field list, fixed JSON shape, verbatim quotes, and
 *                            needs_human_judgement for anything the fields can't express.
 */
import { describeFields } from "./schema.ts";

export function freePrompt(schemeId: string, text: string): string {
  return `Below is the text of an Indian government scheme guideline ("${schemeId}").
Extract the eligibility criteria an applicant organisation must meet.
Reply with only a JSON array. Each item: {"field": ..., "operator": ..., "value": ..., "quote": ...}.

GUIDELINE TEXT:
"""
${text}
"""`;
}

export function fixedPrompt(schemeId: string, text: string): string {
  return `You convert the eligibility section of an Indian government scheme guideline ("${schemeId}") into machine-checkable rules.

ALLOWED FIELDS (use no other field names):
${describeFields()}

OUTPUT: only a JSON array, no prose. Each item is ONE of:
  {"field": "<allowed field>", "operator": "<allowed operator>", "value": <value>, "quote": "<exact sentence>"}
  {"needs_human_judgement": true, "quote": "<exact sentence>", "description": "<why a person must judge this>"}

RULES:
1. "quote" must be copied character for character from the guideline text (at least 4 words). Do not paraphrase, shorten words or fix typos. Rules whose quote is not found in the text are thrown away.
2. Only include criteria the APPLICANT must meet to be eligible. Skip funding amounts, procedures, deadlines and preferences ("priority will be given to ...").
3. Money values are numbers in rupees (5 crore = 50000000, 25 lakh = 2500000).
4. "IN" takes a list; every other operator takes a single value. Enum values must be spelled exactly as listed.
5. If a criterion can't be expressed with the allowed fields (applicant age, education, project viability, location type, a document not in the list, ...), output it as needs_human_judgement. Never invent a field.
6. A criterion that names several allowed entity types ("trusts, societies or Section 8 companies") is ONE rule: entityType IN [...].
7. If the text has no eligibility criteria, reply [].

GUIDELINE TEXT:
"""
${text}
"""`;
}

/** Pulls the first JSON array out of a model reply (tolerates code fences and stray prose). */
export function parseRulesJson(reply: string): unknown[] {
  const start = reply.indexOf("[");
  const end = reply.lastIndexOf("]");
  if (start < 0 || end <= start) return [];
  try {
    const v = JSON.parse(reply.slice(start, end + 1));
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
