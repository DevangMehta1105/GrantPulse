"use client";

import React, { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, FileText, Info } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { cn, formatDate, formatFunding } from "@/lib/utils";
import { SourceBadge, VerificationLine } from "@/components/provenance/SourceBadge";
import { ManualChecks, RuleSourceQuote, RulesSourceLine } from "@/components/provenance/RuleSourceQuote";
import { AstNodeVisualizer } from "@/components/ast/AstNodeVisualizer";
import { EmptyState } from "@/components/ui/PageHeader";
import { listLeafRules } from "@/lib/ast-engine/rules";

const STATE_LABEL: Record<string, string> = {
  Discovered: "Shortlisted",
  "Docs Verified": "Documents ready",
  Drafting: "Preparing",
  Applied: "Submitted",
  "Under Review": "Under review",
  Sanctioned: "Sanctioned",
  Rejected: "Rejected"
};

export default function SchemeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { user } = useAuth();
  const { schemes, currentOrg, getOrgEvaluation, getOrgDocumentReadiness, getOrgReadiness, createNewApplication, applications, isHydrating } = useApp();
  const [isAdding, setIsAdding] = useState(false);

  const scheme = schemes.find(s => s.id === id);

  if (!scheme) {
    return (
      <div className="page">
        {isHydrating ? (
          <div className="card card-pad text-center text-[14px] text-[var(--ink-soft)]">Loading…</div>
        ) : (
          <EmptyState title="Scheme not found" action={<Link href="/schemes" className="btn btn-secondary">Back to schemes</Link>}>
            It may have been removed from the catalog.
          </EmptyState>
        )}
      </div>
    );
  }

  const hasOrg = !!currentOrg.id;
  const evalResult = getOrgEvaluation(scheme.id);
  const readiness = getOrgDocumentReadiness(scheme.id);
  const overall = getOrgReadiness(scheme.id);
  const existingApp = applications.find(a => a.orgId === currentOrg.id && a.schemeId === scheme.id);
  const rules = listLeafRules(scheme.eligibilityAst);
  const mandatoryDocs = scheme.requiredDocuments.filter(d => d.isMandatory);
  const deadline = /^\d{4}-\d{2}-\d{2}/.test(scheme.deadline) ? formatDate(scheme.deadline) : scheme.deadline;

  const handlePrepare = async () => {
    setIsAdding(true);
    await createNewApplication(scheme.id, scheme.maxFundingAmount);
    setIsAdding(false);
    router.push("/pipeline");
  };

  const facts = [
    {
      label: "Readiness",
      value: hasOrg && overall ? `${overall.score}% · ${overall.met} of ${overall.total} met` : "Not checked",
      tone: hasOrg && overall ? (overall.ready ? "ok" : "warn") : undefined
    },
    { label: "Listed maximum", value: formatFunding(scheme.maxFundingAmount, true) },
    { label: "Deadline", value: deadline },
    {
      label: "Eligibility",
      value: hasOrg && evalResult
        ? evalResult.isEligible ? "All rules pass" : `${evalResult.passedRulesCount} of ${evalResult.totalRulesCount} pass`
        : `${rules.length} rules · not checked`,
      tone: hasOrg && evalResult ? (evalResult.isEligible ? "ok" : "warn") : undefined
    },
    {
      label: "Mandatory documents",
      value: hasOrg ? `${readiness.mandatoryVerified} of ${readiness.mandatoryTotal} saved` : `${mandatoryDocs.length} required`
    }
  ];

  return (
    <div className="page">
      <Link href="/schemes" className="inline-flex items-center gap-1.5 text-[14px] text-[var(--ink-soft)] hover:text-[var(--ink)] no-underline mb-6">
        <ArrowLeft className="w-4 h-4" /> All schemes
      </Link>

      {/* Summary */}
      <section className="card card-pad mb-6">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="space-y-3 min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="pill pill-accent">{scheme.grantType}</span>
              <SourceBadge source={scheme.dataSource} />
              <RulesSourceLine rulesSource={scheme.provenance?.rulesSource} />
              {existingApp && <span className="pill pill-ok">In tracker · {STATE_LABEL[existingApp.currentState] || existingApp.currentState}</span>}
            </div>
            <h1 className="page-title">{scheme.title}</h1>
            <p className="text-[15px] text-[var(--ink-soft)]">{scheme.ministryOrFunder}</p>
            <VerificationLine scheme={scheme} />
            <p className="text-[16px] text-[var(--ink)] leading-relaxed pt-1">{scheme.description}</p>
          </div>

          <div className="flex flex-col gap-2 lg:w-60 flex-shrink-0">
            {existingApp ? (
              <Link href="/pipeline" className="btn btn-primary w-full">
                Open in tracker <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <button type="button" onClick={handlePrepare} disabled={isAdding || !hasOrg} className="btn btn-primary w-full">
                {isAdding ? "Adding…" : "Prepare application"}
              </button>
            )}
            <p className="text-[12px] text-[var(--ink-muted)] leading-snug">
              {hasOrg
                ? "Adds this scheme to your tracker. You apply on the official portal yourself."
                : "Add your organisation first to track an application."}
            </p>
          </div>
        </div>

        {scheme.provenance?.notes && (
          <div className="mt-5 p-4 rounded-lg bg-[var(--pending-bg)] text-[14px] text-[var(--ink)] flex gap-3">
            <Info className="w-4 h-4 mt-0.5 text-[var(--pending)] flex-shrink-0" />
            <div><span className="font-semibold">About this entry. </span>{scheme.provenance.notes}</div>
          </div>
        )}

        <dl className="grid grid-cols-2 lg:grid-cols-5 gap-px mt-6 rounded-lg overflow-hidden border border-[var(--rule)] bg-[var(--rule)]">
          {facts.map(f => (
            <div key={f.label} className="bg-[var(--paper)] p-4">
              <dt className="text-[12px] text-[var(--ink-muted)]">{f.label}</dt>
              <dd className={cn(
                "text-[16px] font-semibold mt-0.5 tabular",
                f.tone === "ok" ? "text-[var(--verified)]" : f.tone === "warn" ? "text-[var(--pending)]" : "text-[var(--ink)]"
              )}>
                {f.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px] items-start">
        {/* Rules */}
        <section className="card card-pad space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[22px] text-[var(--ink)]">Eligibility rules</h2>
            {hasOrg && evalResult && (
              <span className={cn("pill", evalResult.isEligible ? "pill-ok" : "pill-warn")}>
                {evalResult.isEligible ? "All pass" : "Action needed"}
              </span>
            )}
          </div>

          {hasOrg && evalResult ? (
            <>
              <p className="text-[14px] text-[var(--ink-soft)]">
                Checked against {currentOrg.name}&apos;s profile and uploaded documents. A registration rule is
                backed by a document when that document passed its offline checks; otherwise it rests on the profile.
              </p>
              {overall && overall.selfDeclaredPasses > 0 && (
                <p className="text-[13px] p-3 rounded-lg bg-[var(--pending-bg)] text-[var(--ink)]">
                  {overall.selfDeclaredPasses} passing rule{overall.selfDeclaredPasses === 1 ? " rests" : "s rest"} only on your profile.{" "}
                  <Link href="/documents" className="underline underline-offset-2">Upload the documents</Link> to back {overall.selfDeclaredPasses === 1 ? "it" : "them"}.
                </p>
              )}
              <AstNodeVisualizer trace={evalResult.trace} />
            </>
          ) : (
            <>
              <ul className="space-y-2">
                {rules.map((rule, i) => (
                  <li key={i} className="flex items-start gap-3 p-4 rounded-lg border border-[var(--rule)] bg-[var(--surface)]">
                    <span className="mark unknown" aria-label="Not checked">?</span>
                    <div className="min-w-0">
                      <span className="text-[14px] font-medium text-[var(--ink)]">{rule.description}</span>
                      {rule.source && <RuleSourceQuote source={rule.source} />}
                    </div>
                  </li>
                ))}
              </ul>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg bg-[var(--paper)]">
                <span className="text-[14px] text-[var(--ink-soft)]">Add your organisation to see which of these you pass.</span>
                <Link href={user ? "/onboarding" : "/signup"} className="btn btn-primary btn-sm">Add organisation</Link>
              </div>
            </>
          )}
          {scheme.provenance?.rulesSource && <ManualChecks rulesSource={scheme.provenance.rulesSource} />}
        </section>

        {/* Documents */}
        <aside className="card card-pad space-y-4 lg:sticky lg:top-24">
          <div className="flex items-center justify-between">
            <h2 className="text-[20px] text-[var(--ink)]">Documents</h2>
            {hasOrg && (
              <span className="text-[13px] font-semibold text-[var(--ink-soft)] tabular">
                {readiness.mandatoryVerified}/{readiness.mandatoryTotal}
              </span>
            )}
          </div>
          {hasOrg && readiness.mandatoryTotal > 0 && (
            <div className="meter" aria-hidden><span style={{ width: `${readiness.score}%` }} /></div>
          )}
          <ul className="space-y-2">
            {scheme.requiredDocuments.map(doc => {
              const saved = hasOrg && readiness.verifiedDocs.some(d => d.docType === doc.docType);
              return (
                <li key={doc.docType} className="flex items-start gap-3 py-2">
                  <span className={cn(
                    "w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5",
                    saved ? "bg-[var(--verified-bg)] text-[var(--verified)]" : "bg-[var(--paper)] text-[var(--ink-muted)] border border-[var(--rule)]"
                  )}>
                    {saved ? <Check className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[14px] font-medium text-[var(--ink)]">{doc.name}</div>
                    <div className="text-[12px] text-[var(--ink-muted)]">
                      {doc.isMandatory ? "Required" : "Optional"}{saved ? " · saved, format OK" : ""}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <Link href="/documents" className="btn btn-secondary w-full">Manage documents</Link>
        </aside>
      </div>
    </div>
  );
}
