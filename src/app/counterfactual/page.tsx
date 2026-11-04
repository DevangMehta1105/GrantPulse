"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useApp } from "@/context/AppContext";
import { formatFunding, formatINR } from "@/lib/utils";
import { Check, ArrowRight } from "lucide-react";
import { Organization } from "@/lib/types";
import { COMMON_COMPLIANCE_MODIFIERS, runCounterfactualAnalysis } from "@/lib/ast-engine/counterfactual";
import { PageHeader } from "@/components/ui/PageHeader";
import { cn } from "@/lib/utils";

/** Whether the organisation already holds what a simulation modifier would add. */
function alreadyHeld(key: string, org: Organization): boolean {
  const f = org.complianceFlags;
  switch (key) {
    case "add_80g": return f.has80G;
    case "add_12a": return f.has12A;
    case "add_ngo_darpan": return f.hasNgoDarpan;
    case "add_csr1": return f.hasCsr1;
    case "add_fcra": return f.hasFcra;
    case "add_udyam_micro": return f.hasUdyam;
    case "add_greenfield": return !!f.isGreenfield;
    default: return false;
  }
}

export default function CounterfactualPage() {
  const { currentOrg, schemes } = useApp();
  const [selectedModifiers, setSelectedModifiers] = useState<string[]>([]);

  const toggleModifier = (key: string) => {
    setSelectedModifiers(prev => 
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    );
  };

  const simulation = runCounterfactualAnalysis(currentOrg, schemes, selectedModifiers);
  const unlocked = simulation.unlockedSchemes;
  const withAmount = unlocked.filter(u => u.fundingAmount > 0);

  return (
    <div className="page space-y-8">
      {/* Header */}
      <PageHeader
        eyebrow="What-if simulator"
        title="What would another registration open up?"
        lede="Tick registrations you don't hold yet to see which catalog entries would then pass all their listed rules. Cost and time figures are rough, unsourced guesses — check them with a CA or the issuing authority."
      />

      {/* Result summary */}
      <div className="card card-pad grid gap-6 md:grid-cols-3">
        <div className="md:col-span-2">
          <div className="label">Result</div>
          <div className="text-[34px] font-serif text-[var(--ink)] leading-tight mt-1">
            {selectedModifiers.length === 0
              ? "Tick a registration to begin"
              : `${unlocked.length} more ${unlocked.length === 1 ? "entry" : "entries"} would pass`}
          </div>
          <p className="text-[14px] text-[var(--ink-soft)] mt-2">
            {selectedModifiers.length === 0
              ? `Checked against ${currentOrg.id ? currentOrg.name : "an empty profile"}.`
              : withAmount.length > 0
                ? `Listed maximums of those with a stated amount add up to ${formatINR(simulation.totalPotentialFundingDelta, true)} — a ceiling, not a forecast.`
                : "None of these list a fixed amount."}
          </p>
        </div>
        <div className="inset p-4 text-[13px] text-[var(--ink-soft)] self-start">
          <div>Organisation</div>
          <div className="font-semibold text-[var(--ink)] text-[14px]">{currentOrg.id ? currentOrg.name : "Not added yet"}</div>
          <div className="mt-2">Entity type</div>
          <div className="font-semibold text-[var(--ink)] text-[14px]">{currentOrg.entityType}</div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] items-start">
        {/* Registrations */}
        <section className="card card-pad space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[20px] text-[var(--ink)]">Registrations</h2>
            <span className="text-[13px] text-[var(--ink-soft)]">{selectedModifiers.length} ticked</span>
          </div>
          <ul className="space-y-2">
            {COMMON_COMPLIANCE_MODIFIERS.map(mod => {
              const isChecked = selectedModifiers.includes(mod.key);
              const held = alreadyHeld(mod.key, currentOrg);
              return (
                <li key={mod.key}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isChecked}
                    disabled={held}
                    onClick={() => toggleModifier(mod.key)}
                    className={cn(
                      "w-full text-left p-4 rounded-lg border flex items-start justify-between gap-3 cursor-pointer disabled:cursor-default",
                      held
                        ? "bg-[var(--paper)] border-[var(--rule)] opacity-70"
                        : isChecked
                          ? "bg-[var(--surface)] border-[var(--ink)] ring-1 ring-[var(--ink)]"
                          : "bg-[var(--surface)] border-[var(--rule)] hover:border-[var(--rule-strong)]"
                    )}
                  >
                    <span>
                      <span className="block text-[14px] font-semibold text-[var(--ink)]">{mod.label}</span>
                      <span className="block text-[13px] text-[var(--ink-soft)] mt-0.5">
                        {held ? "Already held" : `About ${mod.timeframeWeeks} weeks · about ${formatINR(mod.costEstimateInr || 0)} (rough guess)`}
                      </span>
                    </span>
                    <span className={cn(
                      "w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 mt-0.5 border",
                      isChecked || held ? "bg-[var(--ink)] border-[var(--ink)] text-[var(--paper-deep)]" : "border-[var(--rule-strong)]"
                    )}>
                      {(isChecked || held) && <Check className="w-3.5 h-3.5" />}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Entries that would pass */}
        <section className="card card-pad space-y-4">
          <h2 className="text-[20px] text-[var(--ink)]">Entries that would pass <span className="text-[var(--ink-muted)] tabular">({unlocked.length})</span></h2>
          {unlocked.length > 0 ? (
            <ul className="space-y-2">
              {unlocked.map(({ scheme, fundingAmount, unlockedByFixing }) => (
                <li key={scheme.id} className="p-4 rounded-lg border border-[var(--rule)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[15px] font-semibold text-[var(--ink)]">{scheme.title}</div>
                    <div className="text-[13px] text-[var(--ink-soft)]">{scheme.ministryOrFunder}</div>
                    <div className="text-[13px] text-[var(--ink-soft)] mt-1">
                      Needs: <span className="text-[var(--ink)] font-medium">{unlockedByFixing.join(", ")}</span>
                    </div>
                  </div>
                  <div className="flex sm:flex-col items-center sm:items-end gap-2 flex-shrink-0">
                    <span className="text-[14px] font-semibold text-[var(--ink)] tabular">{formatFunding(fundingAmount, true)}</span>
                    <Link href={`/schemes/${scheme.id}`} className="btn btn-secondary btn-sm">
                      View <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[14px] text-[var(--ink-soft)] py-8 text-center">
              {selectedModifiers.length === 0
                ? "Tick one or more registrations to see what they would open up."
                : "These registrations alone wouldn't make any more entries pass all their rules."}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
