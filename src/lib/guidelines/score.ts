/**
 * Module B scoring: compares a method's rules with the student's gold rules for one scheme.
 * Rule level: a rule is correct when field, operator and value all match (ruleKey).
 * Field level: the method used the right profile fields (value may differ).
 * Judgement items aren't matched one to one (their wording varies); their counts are reported.
 */
import { isJudgement, ruleKey, type ExtractedRule } from "./schema.ts";

export interface SchemeScore {
  rule: { tp: number; fp: number; fn: number };
  field: { tp: number; fp: number; fn: number };
  exact: boolean;
  judgement: { predicted: number; gold: number };
  wrongRules: string[]; // predicted keys not in gold (for error analysis)
  missedRules: string[];
}

const counts = (pred: Set<string>, gold: Set<string>) => {
  const tp = [...pred].filter(k => gold.has(k)).length;
  return { tp, fp: pred.size - tp, fn: gold.size - tp };
};

export function scoreScheme(predicted: ExtractedRule[], gold: ExtractedRule[]): SchemeScore {
  const machine = (rs: ExtractedRule[]) => rs.filter(r => !isJudgement(r)) as Extract<ExtractedRule, { field: string }>[];
  const p = new Set(machine(predicted).map(ruleKey));
  const g = new Set(machine(gold).map(ruleKey));
  return {
    rule: counts(p, g),
    field: counts(new Set(machine(predicted).map(r => r.field)), new Set(machine(gold).map(r => r.field))),
    exact: p.size === g.size && [...p].every(k => g.has(k)),
    judgement: { predicted: predicted.filter(isJudgement).length, gold: gold.filter(isJudgement).length },
    wrongRules: [...p].filter(k => !g.has(k)),
    missedRules: [...g].filter(k => !p.has(k))
  };
}

export function prf({ tp, fp, fn }: { tp: number; fp: number; fn: number }) {
  const precision = tp + fp ? tp / (tp + fp) : 0;
  const recall = tp + fn ? tp / (tp + fn) : 0;
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
  return { precision, recall, f1 };
}

/** Micro-average over schemes (sums the counts, then computes precision/recall). */
export function aggregate(scores: SchemeScore[]) {
  const sum = (k: "rule" | "field") => scores.reduce((a, s) => ({ tp: a.tp + s[k].tp, fp: a.fp + s[k].fp, fn: a.fn + s[k].fn }), { tp: 0, fp: 0, fn: 0 });
  return {
    schemes: scores.length,
    rule: prf(sum("rule")),
    field: prf(sum("field")),
    exactShare: scores.length ? scores.filter(s => s.exact).length / scores.length : 0
  };
}
