"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useApp } from "@/context/AppContext";
import { formatINR } from "@/lib/utils";
import { AstNodeVisualizer } from "@/components/ast/AstNodeVisualizer";
import { PageHeader } from "@/components/ui/PageHeader";
import { SourceBadge } from "@/components/provenance/SourceBadge";
import { listLeafRules } from "@/lib/ast-engine/rules";
import { ArrowRight, Compass } from "lucide-react";
import { cn } from "@/lib/utils";

export default function EligibilityPage() {
  const { schemes, currentOrg, getOrgEvaluation } = useApp();
  const [selectedSchemeId, setSelectedSchemeId] = useState<string>("");

  const activeSchemeId = selectedSchemeId || (schemes.length > 0 ? schemes[0].id : "");
  const selectedScheme = schemes.find(s => s.id === activeSchemeId);
  const evalResult = selectedScheme ? getOrgEvaluation(selectedScheme.id) : null;

  return (
    <div className="page space-y-8">
      {/* Header */}
      <PageHeader
        eyebrow="How rules are checked"
        title="Eligibility, rule by rule"
        lede={
          currentOrg.id
            ? <>Each scheme&apos;s listed rules checked against <b>{currentOrg.name}</b>&apos;s profile. Profile details are self-declared.</>
            : "Pick a scheme to read its rules. Add your organisation to see which ones you pass."
        }
      />

      {schemes.length === 0 ? (
        <div className="bg-[var(--paper-deep)] border border-[var(--rule)] rounded-lg p-12 text-center space-y-4 ">
          <div className="w-12 h-12 rounded-full border border-[var(--rule)] bg-[var(--paper)] mx-auto flex items-center justify-center text-[var(--stamp)]">
            <Compass className="w-6 h-6" />
          </div>
          <div className="font-serif text-xl font-bold text-[var(--ink)]">
            Catalog Is Empty
          </div>
          <p className="text-xs text-[var(--ink-soft)] max-w-md mx-auto">
            No catalog entries are loaded. The catalog page lists any entries that failed validation.
          </p>
          <div>
            <Link
              href="/ingestion"
              className="inline-flex items-center gap-2 px-4 py-2 bg-[var(--ink)] text-[var(--paper)] text-xs font-bold rounded hover:bg-[var(--ink-hover)] transition-colors no-underline"
            >
              <span>Open catalog page</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      ) : selectedScheme ? (
        <>
          {/* Scheme Selector Tabs */}
          <div className="space-y-2">
            <div className="label">Scheme</div>
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {schemes.map(scheme => {
                const res = getOrgEvaluation(scheme.id);
                const isSelected = scheme.id === selectedScheme.id;
                return (
                  <button
                    key={scheme.id}
                    onClick={() => setSelectedSchemeId(scheme.id)}
                    className={cn(
                      "h-9 px-3 text-[13px] text-left flex items-center gap-2 flex-shrink-0 cursor-pointer border rounded-lg",
                      isSelected
                        ? "bg-[var(--ink)] text-[var(--paper)] border-[var(--ink)] font-medium shadow-xs"
                        : "bg-[var(--paper-deep)] text-[var(--ink-soft)] border-[var(--rule)] hover:border-[var(--ink)] hover:text-[var(--ink)]"
                    )}
                  >
                    <span className={cn(
                      "w-3.5 h-3.5 rounded-full flex items-center justify-center text-[11px] font-bold",
                      !res ? "bg-[var(--paper-hover)] text-[var(--ink-muted)]" : res.isEligible ? "bg-[var(--verified-bg)] text-[var(--verified)]" : "bg-[var(--stamp-bg)] text-[var(--stamp)]"
                    )}>
                      {!res ? "?" : res.isEligible ? "✓" : "✕"}
                    </span>
                    <span className="truncate max-w-[220px]">{scheme.title}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Signature Case File Container */}
          <div className="casefile" id="casefile-view">
            <div className="casefile-inner">
              <div className="casefile-top">
                <div>
                  <div className="casefile-label">Checked against</div>
                  <div className="casefile-title">{selectedScheme.title}</div>
                  <div className="text-[13px] text-[var(--ink-soft)] mt-1">{selectedScheme.ministryOrFunder}</div>
                </div>
                <SourceBadge source={selectedScheme.dataSource} />
              </div>

              {currentOrg.id && (
                <div className="org-facts inset p-3 mb-5">
                  <div>Organisation<b>{currentOrg.name}</b></div>
                  <div>Entity<b>{currentOrg.entityType}</b></div>
                  <div>Turnover<b className="tabular">{formatINR(currentOrg.turnoverInr, true)}</b></div>
                  <div>Udyam<b>{currentOrg.udyamTier !== 'None' ? currentOrg.udyamTier : 'Not registered'}</b></div>
                </div>
              )}

              {/* AST Tree Visualizer */}
              {evalResult ? (
                <div className="mb-6">
                  <AstNodeVisualizer trace={evalResult.trace} />
                </div>
              ) : (
                <ul className="space-y-2 mb-6">
                  {listLeafRules(selectedScheme.eligibilityAst).map((rule, i) => (
                    <li key={i} className="flex items-start gap-3 p-4 rounded-lg border border-[var(--rule)] bg-[var(--surface)]">
                      <span className="mark unknown" aria-label="Not checked">?</span>
                      <span className="text-[14px] font-medium text-[var(--ink)]">{rule.description}</span>
                    </li>
                  ))}
                </ul>
              )}

              {/* Bottom Stamp Row */}
              <div className="stamp-row">
                <div className="stamp">
                  {!evalResult
                    ? "Not checked yet"
                    : evalResult.isEligible
                      ? "All listed rules pass"
                      : `${evalResult.passedRulesCount} of ${evalResult.totalRulesCount} rules pass`}
                </div>
                <div className="flex items-center gap-3">
                  <Link
                    href={`/schemes/${selectedScheme.id}`}
                    className="btn btn-primary btn-sm"
                  >
                    Open scheme details →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
