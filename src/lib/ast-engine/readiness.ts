/**
 * The combined readiness score: one number for "how ready is this organisation for this scheme".
 *
 * Every scheme rule (module B, checked against the profile and the documents) and every mandatory
 * document (module A) counts as one requirement. Score = requirements met / all requirements.
 * Each requirement keeps its reason, so the number can always be explained line by line.
 * Type-only imports, so `node --test` can run it directly.
 */
import type { EvaluationResult, RequiredDocumentDef, TraceNode } from "../types.ts";
import type { EvidenceKind } from "./evidence.ts";

export interface ReadinessItem {
  kind: "rule" | "document";
  label: string;
  met: boolean;
  reason: string;
  /** For rules backed by a document type: what the answer rests on. */
  evidence?: EvidenceKind;
}

export interface Readiness {
  score: number; // 0-100
  met: number;
  total: number;
  /** All rules pass and every mandatory document is checked. */
  ready: boolean;
  /** Passing registration rules that rest on the profile alone (no checked document). */
  selfDeclaredPasses: number;
  items: ReadinessItem[];
}

function leaves(t: TraceNode): TraceNode[] {
  return t.type === "condition" ? [t] : (t.children ?? []).flatMap(leaves);
}

export function combineReadiness(
  evaluation: EvaluationResult,
  requiredDocs: RequiredDocumentDef[],
  docs: { missingMandatory: RequiredDocumentDef[] }
): Readiness {
  const items: ReadinessItem[] = leaves(evaluation.trace).map(t => ({
    kind: "rule",
    label: t.description,
    met: t.passed,
    reason: t.reason,
    ...(t.evidence ? { evidence: t.evidence.kind } : {})
  }));
  const missing = new Set(docs.missingMandatory.map(d => d.docType));
  for (const d of requiredDocs.filter(r => r.isMandatory)) {
    const ok = !missing.has(d.docType);
    items.push({ kind: "document", label: d.name, met: ok, reason: ok ? "Uploaded; its offline checks passed." : "Not uploaded yet, or its checks failed." });
  }

  const met = items.filter(i => i.met).length;
  const total = items.length;
  return {
    score: total ? Math.round((100 * met) / total) : 0,
    met,
    total,
    ready: evaluation.isEligible && docs.missingMandatory.length === 0,
    selfDeclaredPasses: items.filter(i => i.met && (i.evidence === "self_declared" || i.evidence === "document_problem")).length,
    items
  };
}
