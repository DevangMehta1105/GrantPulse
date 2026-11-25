/**
 * Module B, BASELINE 1: regex and keyword extraction, no LLM.
 * Deliberately simple: it is the comparison point for the LLM methods. Each rule quotes the
 * sentence it matched, so its output can go through the same scoring as the others.
 */
import { ENTITY_TYPES, type ExtractedRule } from "./schema.ts";
import { sentences } from "./text.ts";

const NUM_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10 };
const toNumber = (s: string) => NUM_WORDS[s.toLowerCase()] ?? Number(s.replace(/,/g, ""));
const MULT: Record<string, number> = { crore: 1e7, crores: 1e7, cr: 1e7, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5 };

const ENTITY_WORDS: [RegExp, string][] = [
  [/\btrusts?\b/i, "Trust"],
  [/\bsociet(?:y|ies)\b/i, "Society"],
  [/\bsection\s*8\b|\bsection\s*25\b|not[- ]for[- ]profit compan/i, "Section 8"],
  [/\bprivate limited\b|\bpvt\.? ltd\b|\bcompanies act\b/i, "Private Limited"],
  [/\bLLPs?\b|limited liability partnership/i, "LLP"],
  [/\bpartnership/i, "Partnership"],
  [/\bproprietor/i, "Proprietorship"]
];

const FLAGS: [RegExp, string][] = [
  [/\b12\s*A{1,2}B?\b/, "complianceFlags.has12A"],
  [/\b80\s*G\b/, "complianceFlags.has80G"],
  [/\bFCRA\b/, "complianceFlags.hasFcra"],
  [/\bNGO[- ]?Darpan\b|\bDarpan\b/i, "complianceFlags.hasNgoDarpan"],
  [/\bCSR[- ]?1\b/, "complianceFlags.hasCsr1"],
  [/\bUdyam\b|\bUdyog Aadhaar\b/i, "complianceFlags.hasUdyam"],
  [/\bGST(?:IN)?\b/, "complianceFlags.hasGstin"],
  // Only as a requirement ("owned by women", "the proprietor shall be SC/ST"), not any mention
  // (schemes often just give these groups a higher subsidy). See gold convention for the flags.
  [/(?:owned|led|headed|promoted|run) by\s+(?:an?\s+)?wom[ae]n\b|\bwom[ae]n[- ](?:led|owned)\b|\b(?:should|must|shall) be (?:an?\s+)?wom[ae]n\b/i, "complianceFlags.isWomanLed"],
  [/(?:owned|led|headed|promoted|run) by\s+(?:an?\s+)?(?:SC\s*\/\s*ST|scheduled castes?)\b|\bSC\s*\/\s*ST[- ](?:led|owned)\b|\b(?:should|must|shall) be (?:an?\s+)?(?:SC\s*\/\s*ST|scheduled castes?)\b/i, "complianceFlags.isScStLed"],
  [/\bnew (?:enterprise|unit|project)s?\b|greenfield/i, "complianceFlags.isGreenfield"]
];

export function extractRulesRegex(text: string): ExtractedRule[] {
  const rules: ExtractedRule[] = [];
  const seen = new Set<string>();
  const add = (r: ExtractedRule & { field: string }) => {
    if (seen.has(r.field)) return; // first mention wins
    seen.add(r.field);
    rules.push(r);
  };

  for (const s of sentences(text)) {
    const turnover = s.match(/turnover[^.;]{0,80}?(not exceed\w*|up ?to|below|less than|upto|maximum of|more than|above|exceed\w*|at least|minimum of)[^.;]{0,30}?(?:rs\.?|₹|inr)?\s*([\d,.]+)\s*(crores?|cr|lakhs?|lacs?)/i);
    if (turnover) {
      const v = Math.round(Number(turnover[2].replace(/,/g, "")) * MULT[turnover[3].toLowerCase()]);
      const lower = /more than|above|at least|minimum|^exceed/i.test(turnover[1]) && !/not exceed/i.test(turnover[1]);
      add({ field: "turnoverInr", operator: lower ? "GTE" : "LTE", value: v, quote: s });
    }

    const years = s.match(/\b(\d{1,2}|one|two|three|four|five|six|seven|ten)\s*(?:\(\w+\)\s*)?years?\b[^.;]{0,60}?\b(experience|existence|operation|track record|registered|standing|functioning)/i)
      ?? s.match(/\b(?:existence|operation|track record|registered|functioning)\b[^.;]{0,60}?\b(\d{1,2}|one|two|three|four|five|six|seven|ten)\s*years?/i);
    if (years) add({ field: "yearsOfOperation", operator: "GTE", value: toNumber(years[1]), quote: s });

    if (/eligib|can apply|applicant|should be|must be|registered as/i.test(s)) {
      const types = ENTITY_WORDS.filter(([re]) => re.test(s)).map(([, t]) => t);
      if (types.length) add({ field: "entityType", operator: "IN", value: types.filter(t => ENTITY_TYPES.includes(t)), quote: s });
    }

    const tiers = ["Micro", "Small", "Medium"].filter(t => new RegExp(`\\b${t}\\b`, "i").test(s));
    if (tiers.length && /enterprise|MSME|unit/i.test(s)) add({ field: "udyamTier", operator: "IN", value: tiers, quote: s });

    for (const [re, field] of FLAGS) {
      // "SC/ST and/or women" is an OR across two fields: a human decides (gold convention 9).
      if (re.test(s) && !/and\s*\/\s*or/i.test(s)) add({ field, operator: "EQUALS", value: true, quote: s });
    }
  }
  // Gold convention 8: one value -> EQUALS, several -> IN.
  return rules.map(r => ("value" in r && Array.isArray(r.value) && r.value.length === 1 ? { ...r, operator: "EQUALS", value: r.value[0] } : r) as ExtractedRule);
}
