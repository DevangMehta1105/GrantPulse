"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Search, ArrowRight, Building2, Info } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { cn, formatFunding, formatDate } from "@/lib/utils";
import { listLeafRules } from "@/lib/ast-engine/rules";
import { SourceBadge, VerificationLine } from "@/components/provenance/SourceBadge";
import { RulesSourceLine } from "@/components/provenance/RuleSourceQuote";
import { PageHeader, EmptyState } from "@/components/ui/PageHeader";
import { CATALOG_VERSION } from "@/data/catalog";

type StatusFilter = "ALL" | "ELIGIBLE" | "ACTION_NEEDED" | "IN_PIPELINE";
type SortKey = "READINESS" | "AMOUNT";

const STATE_LABEL: Record<string, string> = {
  Discovered: "Shortlisted",
  "Docs Verified": "Documents ready",
  Drafting: "Preparing",
  Applied: "Submitted",
  "Under Review": "Under review",
  Sanctioned: "Sanctioned",
  Rejected: "Rejected"
};

function displayDeadline(deadline: string) {
  return /^\d{4}-\d{2}-\d{2}/.test(deadline) ? formatDate(deadline) : deadline;
}

export default function SchemesPage() {
  const { schemes, currentOrg, getOrgEvaluation, getOrgReadiness, applications, isHydrating } = useApp();
  const { user } = useAuth();
  const hasOrg = !!currentOrg.id;

  const [query, setQuery] = useState("");
  const [grantType, setGrantType] = useState("ALL");
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [sortBy, setSortBy] = useState<SortKey>("READINESS");

  const enriched = useMemo(() => {
    const seen = new Set<string>();
    return schemes
      .filter(s => {
        const key = (s.title || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map(scheme => ({
        scheme,
        result: getOrgEvaluation(scheme.id),
        readiness: getOrgReadiness(scheme.id),
        ruleCount: listLeafRules(scheme.eligibilityAst).length,
        app: applications.find(a => a.orgId === currentOrg.id && a.schemeId === scheme.id)
      }));
  }, [schemes, getOrgEvaluation, getOrgReadiness, currentOrg, applications]);

  const counts = {
    ALL: enriched.length,
    ELIGIBLE: enriched.filter(e => e.result?.isEligible).length,
    ACTION_NEEDED: enriched.filter(e => hasOrg && !e.result?.isEligible).length,
    IN_PIPELINE: enriched.filter(e => e.app).length
  };

  const q = query.trim().toLowerCase();
  const visible = enriched
    .filter(({ scheme, result, app }) => {
      const matchesQuery =
        !q ||
        [scheme.title, scheme.description, scheme.ministryOrFunder, ...scheme.sector].some(t => t.toLowerCase().includes(q));
      const matchesType = grantType === "ALL" || scheme.grantType === grantType;
      const matchesStatus =
        status === "ALL" ||
        (status === "ELIGIBLE" && !!result?.isEligible) ||
        (status === "ACTION_NEEDED" && hasOrg && !result?.isEligible) ||
        (status === "IN_PIPELINE" && !!app);
      return matchesQuery && matchesType && matchesStatus;
    })
    .sort((a, b) => {
      if (sortBy === "AMOUNT") return b.scheme.maxFundingAmount - a.scheme.maxFundingAmount;
      // Readiness (rules + documents) first; rules passed breaks ties.
      return (b.readiness?.score || 0) - (a.readiness?.score || 0) || (b.result?.matchScore || 0) - (a.result?.matchScore || 0);
    });

  const grantTypes = Array.from(new Set(schemes.map(s => s.grantType)));

  const tabs: { key: StatusFilter; label: string; disabled?: boolean }[] = [
    { key: "ALL", label: "All" },
    { key: "ELIGIBLE", label: "All rules pass", disabled: !hasOrg },
    { key: "ACTION_NEEDED", label: "Needs action", disabled: !hasOrg },
    { key: "IN_PIPELINE", label: "In tracker" }
  ];

  return (
    <div className="page">
      <PageHeader
        eyebrow={`Scheme catalog · version ${CATALOG_VERSION}`}
        title="Government schemes & CSR categories"
        lede={
          <>
            A hand-curated catalog checked against your organisation&apos;s profile. Entries are not fetched
            live — open the official source before relying on one.
          </>
        }
        actions={
          hasOrg ? (
            <div className="card px-4 py-3 flex items-center gap-3">
              <Building2 className="w-5 h-5 text-[var(--ink-soft)]" />
              <div>
                <div className="text-[12px] text-[var(--ink-soft)]">Checking for</div>
                <div className="text-[14px] font-semibold text-[var(--ink)] max-w-[220px] truncate">{currentOrg.name}</div>
              </div>
            </div>
          ) : undefined
        }
      />

      {!hasOrg && (
        <div className="card card-pad mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[var(--surface)]">
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-[var(--stamp)] mt-0.5 flex-shrink-0" />
            <div>
              <div className="font-semibold text-[var(--ink)]">Add your organisation to see which rules you pass</div>
              <p className="text-[14px] text-[var(--ink-soft)]">Until then you can browse every scheme and read its rules.</p>
            </div>
          </div>
          <Link href={user ? "/onboarding" : "/signup"} className="btn btn-primary">Add organisation</Link>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3 mb-6">
        <div role="tablist" aria-label="Filter by status" className="flex gap-1 p-1 rounded-lg bg-[var(--paper-hover)] overflow-x-auto no-scrollbar">
          {tabs.map(tab => (
            <button
              key={tab.key}
              role="tab"
              type="button"
              aria-selected={status === tab.key}
              disabled={tab.disabled}
              onClick={() => setStatus(tab.key)}
              className={cn(
                "h-8 px-3 rounded-md text-[13px] font-medium whitespace-nowrap cursor-pointer disabled:cursor-not-allowed disabled:opacity-40",
                status === tab.key ? "bg-[var(--surface)] text-[var(--ink)] shadow-[var(--shadow-card)]" : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
              )}
            >
              {tab.label} <span className="tabular text-[var(--ink-muted)]">{counts[tab.key]}</span>
            </button>
          ))}
        </div>

        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search by name, funder or sector"
            aria-label="Search schemes"
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-[var(--rule-strong)] bg-[var(--surface)] text-[14px] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--ink)]"
          />
        </div>

        <div className="flex gap-2">
          <select
            value={grantType}
            onChange={e => setGrantType(e.target.value)}
            aria-label="Grant type"
            className="h-10 px-3 rounded-lg border border-[var(--rule-strong)] bg-[var(--surface)] text-[14px] text-[var(--ink)] cursor-pointer"
          >
            <option value="ALL">All types</option>
            {grantTypes.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as SortKey)}
            aria-label="Sort by"
            className="h-10 px-3 rounded-lg border border-[var(--rule-strong)] bg-[var(--surface)] text-[14px] text-[var(--ink)] cursor-pointer"
          >
            <option value="READINESS">Sort: readiness</option>
            <option value="AMOUNT">Sort: listed maximum</option>
          </select>
        </div>
      </div>

      {/* Results */}
      {visible.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map(({ scheme, result, readiness, ruleCount, app }) => {
            const passed = result?.passedRulesCount ?? 0;
            const total = result?.totalRulesCount ?? ruleCount;
            const docItems = readiness?.items.filter(i => i.kind === "document") ?? [];
            const docsMet = docItems.filter(i => i.met).length;
            return (
              <article key={scheme.id} className="card interactive-card p-5 flex flex-col">
                <div className="flex flex-wrap items-center gap-1.5 mb-3">
                  <span className="pill pill-accent">{scheme.grantType}</span>
                  <SourceBadge source={scheme.dataSource} />
                  <RulesSourceLine rulesSource={scheme.provenance?.rulesSource} />
                  {app && <span className="pill pill-ok">In tracker · {STATE_LABEL[app.currentState] || app.currentState}</span>}
                </div>

                <h2 className="text-[19px] leading-snug text-[var(--ink)]">
                  <Link href={`/schemes/${scheme.id}`} className="no-underline hover:underline decoration-[var(--rule-strong)] underline-offset-4">
                    {scheme.title}
                  </Link>
                </h2>
                <p className="text-[13px] text-[var(--ink-soft)] mt-1">{scheme.ministryOrFunder}</p>
                <p className="text-[14px] text-[var(--ink-soft)] mt-3 line-clamp-2 leading-relaxed">{scheme.description}</p>

                <dl className="grid grid-cols-2 gap-3 mt-4 text-[13px]">
                  <div>
                    <dt className="text-[var(--ink-muted)]">Listed maximum</dt>
                    <dd className="font-semibold text-[var(--ink)] tabular">{formatFunding(scheme.maxFundingAmount, true)}</dd>
                  </div>
                  <div>
                    <dt className="text-[var(--ink-muted)]">Deadline</dt>
                    <dd className="font-semibold text-[var(--ink)]">{displayDeadline(scheme.deadline)}</dd>
                  </div>
                </dl>

                <div className="mt-4 pt-4 border-t border-[var(--rule)] space-y-2">
                  {hasOrg && result && readiness ? (
                    <>
                      <div className="flex items-center justify-between text-[13px]">
                        <span className={cn("font-semibold", readiness.ready ? "text-[var(--verified)]" : "text-[var(--ink)]")}>
                          {readiness.ready ? "Ready: rules and documents" : `Readiness · ${readiness.met} of ${readiness.total} met`}
                        </span>
                        <span className="text-[var(--ink-muted)] tabular">{readiness.score}%</span>
                      </div>
                      <div className="meter" aria-hidden>
                        <span style={{ width: `${readiness.score}%`, background: readiness.ready ? "var(--verified)" : "var(--pending)" }} />
                      </div>
                      <div className="text-[12px] text-[var(--ink-muted)] tabular">
                        Rules {passed} of {total} pass · documents {docsMet} of {docItems.length} checked
                        {readiness.selfDeclaredPasses > 0 && ` · ${readiness.selfDeclaredPasses} self-declared`}
                      </div>
                    </>
                  ) : (
                    <div className="text-[13px] text-[var(--ink-soft)]">{total} eligibility {total === 1 ? "rule" : "rules"} · add your organisation to check</div>
                  )}
                  <VerificationLine scheme={scheme} />
                </div>

                <Link href={`/schemes/${scheme.id}`} className="btn btn-secondary mt-4 w-full">
                  {app ? "View details" : "Check eligibility"} <ArrowRight className="w-4 h-4" />
                </Link>
              </article>
            );
          })}
        </div>
      ) : isHydrating && schemes.length === 0 ? (
        <div className="card card-pad text-center text-[14px] text-[var(--ink-soft)]">Loading…</div>
      ) : (
        <EmptyState
          title={schemes.length === 0 ? "The catalog is empty" : "No schemes match these filters"}
          action={
            schemes.length === 0 ? (
              <span className="text-[14px] text-[var(--ink-soft)]">Add entries in src/data/catalog.ts.</span>
            ) : (
              <button type="button" className="btn btn-secondary" onClick={() => { setQuery(""); setGrantType("ALL"); setStatus("ALL"); }}>
                Clear filters
              </button>
            )
          }
        >
          {schemes.length === 0 ? "The catalog page lists any entries that failed validation." : "Try a different search or filter."}
        </EmptyState>
      )}
    </div>
  );
}
