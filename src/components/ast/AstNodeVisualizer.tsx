"use client";

import React, { useState } from "react";
import { TraceNode } from "@/lib/types";
import { Check, ChevronDown, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { RuleSourceQuote } from "@/components/provenance/RuleSourceQuote";
import type { EvidenceKind } from "@/lib/ast-engine/evidence";

interface AstNodeVisualizerProps {
  trace: TraceNode;
  level?: number;
}

/** Formats rule values. Only large numbers are money; small ones (e.g. years) are shown as-is. */
function formatRuleValue(val: unknown): string {
  if (typeof val === "number") {
    if (val >= 10000000) return `₹${(val / 10000000).toFixed(1).replace(/\.0$/, "")} Cr`;
    if (val >= 100000) return `₹${(val / 100000).toFixed(1).replace(/\.0$/, "")} L`;
    if (val >= 1000) return `₹${val.toLocaleString("en-IN")}`;
    return String(val);
  }
  if (typeof val === "boolean") return val ? "Yes" : "No";
  if (Array.isArray(val)) return val.join(", ");
  if (val === undefined || val === null || val === "") return "Not provided";
  return String(val);
}

/** What a "must hold X" answer rests on: a checked document, or only the self-declared profile. */
const EVIDENCE: Record<EvidenceKind, { label: string; cls: string }> = {
  document: { label: "Document checked", cls: "pill-ok" },
  expired: { label: "Document expired", cls: "pill-accent" },
  document_problem: { label: "Document failed checks", cls: "pill-warn" },
  self_declared: { label: "Self-declared", cls: "pill-neutral" }
};

const GROUP_LABEL: Record<string, string> = {
  AND: "All of these must pass",
  OR: "Any one of these must pass",
  NOT: "None of these may pass"
};

export function AstNodeVisualizer({ trace, level = 0 }: AstNodeVisualizerProps) {
  const [open, setOpen] = useState(true);
  const isGroup = trace.type === "group" && !!trace.children?.length;

  if (isGroup) {
    return (
      <div className={cn(level > 0 && "ml-4 pl-4 border-l-2 border-[var(--rule)]")}>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="flex items-center gap-2 py-2 text-[13px] font-semibold text-[var(--ink-soft)] hover:text-[var(--ink)] cursor-pointer"
        >
          {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          {GROUP_LABEL[trace.operator] || trace.operator}
          <span className={cn("pill", trace.passed ? "pill-ok" : "pill-accent")}>{trace.passed ? "Passes" : "Fails"}</span>
        </button>
        {open && (
          <div className="space-y-2">
            {trace.children!.map(child => (
              <AstNodeVisualizer key={child.id} trace={child} level={level + 1} />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex items-start gap-3 p-4 rounded-lg border bg-[var(--surface)]",
        trace.passed ? "border-[var(--rule)]" : "border-[var(--stamp)]/30 bg-[var(--stamp-bg)]/40"
      )}
    >
      <span className={cn("mark", trace.passed ? "yes" : "no")} aria-label={trace.passed ? "Passes" : "Fails"}>
        {trace.passed ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[14px] font-semibold text-[var(--ink)]">{trace.description}</span>
          {trace.evidence && <span className={cn("pill", EVIDENCE[trace.evidence.kind].cls)}>{EVIDENCE[trace.evidence.kind].label}</span>}
        </div>
        <div className="text-[13px] text-[var(--ink-soft)] mt-0.5">{trace.reason}</div>
        {trace.source && <RuleSourceQuote source={trace.source} />}
        {trace.targetValue !== undefined && (
          <div className="mt-2 grid grid-cols-2 gap-3 text-[13px] max-w-md">
            <div>
              <div className="text-[var(--ink-muted)] text-[12px]">Rule requires</div>
              <div className="font-medium text-[var(--ink)]">{formatRuleValue(trace.targetValue)}</div>
            </div>
            <div>
              <div className="text-[var(--ink-muted)] text-[12px]">Your profile</div>
              <div className={cn("font-medium", trace.passed ? "text-[var(--verified)]" : "text-[var(--stamp)]")}>
                {formatRuleValue(trace.actualValue)}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
