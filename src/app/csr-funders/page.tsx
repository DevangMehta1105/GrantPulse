"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Building2, Info, X } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/PageHeader";
import { ALL_INDIA, CAUSES, STATE_NOT_MENTIONED, causesForSector } from "@/lib/csr/causes";
import { formatLakh, rankFunders, type FunderMatch } from "@/lib/csr/match";
import type { CsrData } from "@/lib/csr/import";

/** The CSR catalog entry whose readiness to show for a cause. All four share the same CSR rules and documents. */
const CAUSE_TO_SCHEME: Record<string, string> = {
  education: "scheme-csr-sch7-education",
  skills_livelihood: "scheme-csr-sch7-education",
  health: "scheme-csr-sch7-health-water",
  poverty_nutrition: "scheme-csr-sch7-health-water",
  water_sanitation: "scheme-csr-sch7-health-water",
  environment: "scheme-csr-sch7-environment",
  animal_welfare: "scheme-csr-sch7-environment",
  rural_slum: "scheme-csr-sch7-rural",
};
const NGO_TYPES = ["Trust", "Society", "Section 8"];
type SortKey = "fit" | "past";
const PAGE = 15;

export default function CsrFundersPage() {
  const { currentOrg, schemes, getOrgReadiness } = useApp();
  const { user } = useAuth();
  const hasOrg = !!currentOrg.id;

  // The data (≈ 600 KB) is loaded only when this page opens.
  const [data, setData] = useState<CsrData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => {
    import("@/data/csr-data.json")
      .then(m => setData((m.default ?? m) as unknown as CsrData))
      .catch(e => setLoadError(String(e)));
  }, []);

  // The form starts from the organisation's profile; nothing here is saved.
  const [causes, setCauses] = useState<string[]>([]);
  const [states, setStates] = useState<string[]>([]);
  const [askLakh, setAskLakh] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("fit");
  const [shown, setShown] = useState(PAGE);
  const [prefilledFor, setPrefilledFor] = useState<string | null>(null);
  if (prefilledFor !== currentOrg.id) {
    setPrefilledFor(currentOrg.id);
    setCauses(hasOrg ? causesForSector(currentOrg.sector || "") : []);
    setStates(hasOrg && currentOrg.state ? [currentOrg.state] : []);
    setShown(PAGE);
  }

  const stateOptions = useMemo(
    () => (data?.states ?? []).filter(s => s !== ALL_INDIA && s !== STATE_NOT_MENTIONED),
    [data]
  );
  const ask = Number(askLakh);
  const matches = useMemo(() => {
    if (!data || causes.length === 0) return [];
    const ranked = rankFunders(data, { causes, states, askLakh: ask > 0 ? ask : undefined });
    // "Past spend" is the evaluation's strongest baseline: spend on these causes in these states (All India not counted).
    return sortBy === "past"
      ? ranked.filter(m => m.localSpendLakh > 0).sort((a, b) => b.localSpendLakh - a.localSpendLakh || a.cin.localeCompare(b.cin))
      : ranked;
  }, [data, causes, states, ask, sortBy]);

  const toggleCause = (id: string) => {
    setCauses(cs => (cs.includes(id) ? cs.filter(c => c !== id) : [...cs, id]));
    setShown(PAGE);
  };

  // CSR readiness of the organisation itself (CSR-1, 12A, 3 years, ...), from the catalog's CSR rules.
  const csrScheme =
    schemes.find(s => s.id === CAUSE_TO_SCHEME[causes.find(c => CAUSE_TO_SCHEME[c]) ?? ""]) ??
    schemes.find(s => s.grantType === "CSR Grant");
  const readiness = hasOrg && csrScheme ? getOrgReadiness(csrScheme.id) : null;
  const notMet = readiness?.items.filter(i => !i.met) ?? [];
  const isNgo = NGO_TYPES.includes(currentOrg.entityType);

  return (
    <div className="page">
      <PageHeader
        eyebrow="CSR funders · module C"
        title="Companies likely to fund your work"
        lede={
          <>
            Ranked from {data ? `${data.companies.length} companies'` : "listed companies'"} reported CSR projects
            {data ? `, FY ${data.years[0]} to ${data.years.at(-1)}` : ""} (National CSR Portal, MCA, via India Data Portal).
            A ranking says who has funded this kind of work before — not that a company has an open call.
          </>
        }
        actions={
          hasOrg ? (
            <div className="card px-4 py-3 flex items-center gap-3">
              <Building2 className="w-5 h-5 text-[var(--ink-soft)]" />
              <div>
                <div className="text-[12px] text-[var(--ink-soft)]">Matching for</div>
                <div className="text-[14px] font-semibold text-[var(--ink)] max-w-[220px] truncate">{currentOrg.name}</div>
              </div>
            </div>
          ) : undefined
        }
      />

      {/* The organisation's own CSR readiness */}
      {hasOrg ? (
        <section className="card card-pad mb-6">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="eyebrow">Can you receive CSR funds?</div>
              {!isNgo && (
                <p className="text-[14px] text-[var(--pending)]">
                  CSR money is spent through trusts, societies and Section 8 companies; a {currentOrg.entityType} usually cannot be the implementing agency.
                </p>
              )}
              {readiness ? (
                <>
                  <p className="text-[15px] text-[var(--ink)] font-semibold">
                    {readiness.ready ? "Ready: every CSR rule and document is met" : `CSR readiness · ${readiness.met} of ${readiness.total} met`}
                  </p>
                  {notMet.length > 0 && (
                    <ul className="text-[13px] text-[var(--ink-soft)] list-disc pl-5">
                      {notMet.map(i => (
                        <li key={i.label}><span className="text-[var(--ink)]">{i.label}</span> — {i.reason}</li>
                      ))}
                    </ul>
                  )}
                  <p className="text-[12px] text-[var(--ink-muted)]">
                    The same CSR rules (CSR Rules 2014, Rule 4) apply whichever company funds you.
                  </p>
                </>
              ) : (
                <p className="text-[14px] text-[var(--ink-soft)]">The CSR rules are not in the catalog.</p>
              )}
            </div>
            {csrScheme && (
              <Link href={`/schemes/${csrScheme.id}`} className="btn btn-secondary flex-shrink-0">
                See the CSR rules <ArrowRight className="w-4 h-4" />
              </Link>
            )}
          </div>
        </section>
      ) : (
        <div className="card card-pad mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-[var(--stamp)] mt-0.5 flex-shrink-0" />
            <div>
              <div className="font-semibold text-[var(--ink)]">Add your organisation to check your CSR readiness</div>
              <p className="text-[14px] text-[var(--ink-soft)]">You can still pick causes and states below to see the ranking.</p>
            </div>
          </div>
          <Link href={user ? "/onboarding" : "/signup"} className="btn btn-primary">Add organisation</Link>
        </div>
      )}

      {/* What the NGO works on */}
      <section className="card card-pad mb-6 space-y-5">
        <div>
          <div className="text-[14px] font-semibold text-[var(--ink)] mb-1">Causes you work on</div>
          <p className="text-[13px] text-[var(--ink-muted)] mb-3">Grouped from the Schedule VII sectors in the data. Government funds (PM Relief Fund, Swachh Bharat Kosh…) are left out: an NGO cannot receive them.</p>
          <div className="flex flex-wrap gap-2">
            {CAUSES.map(c => {
              const on = causes.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleCause(c.id)}
                  className={cn(
                    "h-8 px-3 rounded-full border text-[13px] cursor-pointer",
                    on ? "bg-[var(--ink)] text-[var(--paper-deep)] border-[var(--ink)]" : "bg-[var(--surface)] text-[var(--ink-soft)] border-[var(--rule-strong)] hover:text-[var(--ink)]"
                  )}
                >
                  {c.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <div className="text-[14px] font-semibold text-[var(--ink)] mb-2">States you work in</div>
            <div className="flex flex-wrap gap-2 mb-2">
              {states.map(s => (
                <span key={s} className="pill pill-neutral">
                  {s}
                  <button type="button" aria-label={`Remove ${s}`} onClick={() => setStates(xs => xs.filter(x => x !== s))} className="ml-1 cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
              {states.length === 0 && <span className="text-[13px] text-[var(--ink-muted)]">Any state</span>}
            </div>
            <select
              value=""
              onChange={e => { if (e.target.value) setStates(xs => [...xs, e.target.value]); setShown(PAGE); }}
              aria-label="Add a state"
              className="h-10 px-3 rounded-lg border border-[var(--rule-strong)] bg-[var(--surface)] text-[14px] text-[var(--ink)] cursor-pointer w-full"
            >
              <option value="">Add a state…</option>
              {stateOptions.filter(s => !states.includes(s)).map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="ask" className="text-[14px] font-semibold text-[var(--ink)] mb-2 block">Amount you are seeking (₹ lakh, optional)</label>
            <input
              id="ask"
              type="number"
              min={0}
              inputMode="decimal"
              value={askLakh}
              onChange={e => setAskLakh(e.target.value)}
              placeholder="e.g. 25"
              className="w-full h-10 px-3 rounded-lg border border-[var(--rule-strong)] bg-[var(--surface)] text-[14px] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--ink)]"
            />
            <p className="text-[12px] text-[var(--ink-muted)] mt-1">Compared with each company&apos;s average project on these causes.</p>
          </div>
        </div>
      </section>

      {/* Results */}
      {loadError ? (
        <div className="card card-pad text-[14px] text-[var(--stamp)]">Could not load the CSR data: {loadError}</div>
      ) : !data ? (
        <div className="card card-pad text-center text-[14px] text-[var(--ink-soft)]">Loading CSR data…</div>
      ) : causes.length === 0 ? (
        <div className="card card-pad text-center text-[14px] text-[var(--ink-soft)]">Pick at least one cause to see companies.</div>
      ) : (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <p className="text-[14px] text-[var(--ink-soft)]">
              <span className="font-semibold text-[var(--ink)] tabular">{matches.length}</span> companies have funded {causes.length === 1 ? "this cause" : "these causes"}
              {sortBy === "past" && states.length > 0 ? " in your states" : ""}.
            </p>
            <select
              value={sortBy}
              onChange={e => { setSortBy(e.target.value as SortKey); setShown(PAGE); }}
              aria-label="Sort by"
              className="h-10 px-3 rounded-lg border border-[var(--rule-strong)] bg-[var(--surface)] text-[14px] text-[var(--ink)] cursor-pointer"
            >
              <option value="fit">Sort: fit score</option>
              <option value="past">Sort: past spend on these causes in your states</option>
            </select>
          </div>

          <ol className="space-y-3">
            {matches.slice(0, shown).map((m, i) => <FunderCard key={m.cin} rank={i + 1} m={m} />)}
          </ol>
          {shown < matches.length && (
            <button type="button" onClick={() => setShown(n => n + PAGE)} className="btn btn-secondary w-full mt-4">
              Show {Math.min(PAGE, matches.length - shown)} more
            </button>
          )}

          <div className="card card-pad mt-8 text-[13px] text-[var(--ink-soft)] space-y-2">
            <div className="font-semibold text-[var(--ink)]">How well does this ranking work?</div>
            <p>
              Tested against history: learning from FY 2014-15 to 2018-19 and checking who actually funded each cause in each state in
              FY 2019-20 and 2020-21 (188 cause–state pairs), about 2 of the fit score&apos;s top 10 did (precision@10 21.9%), against 0.5 for the
              biggest CSR spenders overall and 0.3 at random. Ranking by past spend on the cause in the state did better still (41.2%), because
              large companies that give across many causes repeat most reliably; switch the sort above to see that list.
            </p>
            <p>
              Limits: listed companies only (about half of all CSR spend); the data ends in FY 2020-21; states only, as districts are mostly
              missing. The data records projects, not which NGO ran them.
            </p>
          </div>
        </>
      )}
    </div>
  );
}

function FunderCard({ rank, m }: { rank: number; m: FunderMatch }) {
  return (
    <li className="card p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="text-[12px] text-[var(--ink-muted)] tabular">#{rank} · CIN {m.cin}</div>
          <h2 className="text-[18px] leading-snug text-[var(--ink)]">{m.name}</h2>
          <p className="text-[13px] text-[var(--ink-soft)] mt-0.5">
            {formatLakh(m.matchedSpendLakh)} on these causes in your states (All India included) · total CSR {formatLakh(m.totalSpendLakh)}
            {m.lastYear ? ` · last gave to them FY ${m.lastYear}` : ""}
          </p>
        </div>
        <div className="text-right flex-shrink-0">
          <div className="text-[24px] font-semibold text-[var(--ink)] tabular leading-none">{Math.round(m.score * 100)}</div>
          <div className="text-[12px] text-[var(--ink-muted)]">fit score</div>
        </div>
      </div>
      <dl className="mt-4 grid gap-2.5">
        {m.signals.map(s => (
          <div key={s.id} className="grid grid-cols-[130px_60px_1fr] max-sm:grid-cols-[110px_1fr] gap-x-3 items-center text-[13px]">
            <dt className="text-[var(--ink)] font-medium">{s.label}</dt>
            <div className="meter max-sm:hidden" aria-hidden>
              <span style={{ width: `${Math.round(s.score * 100)}%`, background: s.score >= 0.6 ? "var(--verified)" : "var(--pending)" }} />
            </div>
            <dd className="text-[var(--ink-soft)]">
              <span className="tabular text-[var(--ink-muted)] mr-1.5">{Math.round(s.score * 100)}</span>
              {s.reason}
            </dd>
          </div>
        ))}
      </dl>
    </li>
  );
}
