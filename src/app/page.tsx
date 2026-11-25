"use client";

import React from "react";
import Link from "next/link";
import { DemoDataCard } from "@/components/demo/DemoDataCard";
import { ArrowRight, FileCheck2, ListChecks, Route, Check, X } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { formatINR } from "@/lib/utils";
import { SourceBadge, VerificationLine } from "@/components/provenance/SourceBadge";
import { listLeafRules } from "@/lib/ast-engine/rules";
import { TraceNode } from "@/lib/types";

/** Flattens the evaluator's trace into the leaf rules that were actually checked. */
function leafTrace(node: TraceNode | undefined): TraceNode[] {
  if (!node) return [];
  if (!node.children || node.children.length === 0) return node.type === "condition" ? [node] : [];
  return node.children.flatMap(leafTrace);
}

const STEPS = [
  {
    icon: ListChecks,
    title: "Check the rules",
    body: "Your registrations, turnover and entity type are checked against each scheme's listed eligibility rules — with the reason for every pass or fail.",
    href: "/schemes",
    cta: "Browse schemes"
  },
  {
    icon: FileCheck2,
    title: "Gather the documents",
    body: "Record your certificates once. GrantPulse checks each registration number's format and shows which documents each scheme still needs.",
    href: "/documents",
    cta: "Open documents"
  },
  {
    icon: Route,
    title: "Track to sanction",
    body: "Draft from a template, submit on the official portal yourself, and record each stage. After sanction, log spending and print a draft utilization certificate.",
    href: "/pipeline",
    cta: "Open tracker"
  }
];

export default function HomePage() {
  const { currentOrg, schemes, getOrgEvaluation, getOrgReadiness, hasDemoData } = useApp();
  const { user } = useAuth();
  const hasOrg = !!currentOrg.id;

  // Pick the scheme to show: the most ready one (rules + documents) for an enrolled organisation,
  // else the first catalog entry.
  const evaluations = hasOrg
    ? schemes.map(s => ({ scheme: s, result: getOrgEvaluation(s.id), readiness: getOrgReadiness(s.id) }))
    : [];
  const featured = hasOrg
    ? [...evaluations].sort((a, b) =>
        (b.readiness?.score || 0) - (a.readiness?.score || 0) || (b.result?.matchScore || 0) - (a.result?.matchScore || 0))[0]?.scheme
    : schemes[0];
  const featuredReadiness = featured && hasOrg ? getOrgReadiness(featured.id) : null;
  const fullyReady = evaluations.filter(e => e.readiness?.ready).length;
  const evalResult = featured && hasOrg ? getOrgEvaluation(featured.id) : null;
  const checkedRules = leafTrace(evalResult?.trace);
  const uncheckedRules = featured && !hasOrg ? listLeafRules(featured.eligibilityAst) : [];

  const eligible = evaluations.filter(e => e.result?.isEligible).map(e => e.scheme);
  const listedMaximum = eligible.filter(s => s.maxFundingAmount > 0).reduce((sum, s) => sum + s.maxFundingAmount, 0);

  return (
    <div>
      {/* ---------- Hero ---------- */}
      <section className="wrap pt-12 md:pt-20 pb-16">
        {user && !user.onboardingCompleted && (
          <div className="card card-pad mb-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-[var(--pending)]/40 bg-[var(--pending-bg)]">
            <div>
              <div className="font-semibold text-[var(--ink)]">Your organisation profile isn&apos;t finished</div>
              <p className="text-[14px] text-[var(--ink-soft)]">
                Signed in as {user.email}. Eligibility checks need your registrations and turnover to mean anything.
              </p>
            </div>
            <Link href="/onboarding" className="btn btn-primary">Finish profile</Link>
          </div>
        )}

        {(!hasOrg || hasDemoData) && <DemoDataCard className="mb-10" />}

        <div className="grid lg:grid-cols-[1fr_1.05fr] gap-12 lg:gap-14 items-start">
          {/* Left: message */}
          <div className="space-y-6 lg:pt-6">
            <div className="eyebrow">For Indian MSMEs &amp; NGOs</div>
            <h1 className="text-[40px] md:text-[54px] leading-[1.06] font-serif text-[var(--ink)]">
              Know which grants you qualify for — and exactly why.
            </h1>
            <p className="text-[18px] leading-relaxed text-[var(--ink-soft)] max-w-[52ch]">
              GrantPulse checks your organisation against the eligibility rules of a curated catalog of
              government schemes and CSR categories, shows the reason behind every result, and tells you
              what to fix next.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link href="/schemes" className="btn btn-primary h-11 px-5 text-[15px]">
                See your matches <ArrowRight className="w-4 h-4" />
              </Link>
              {!hasOrg && (
                <Link href={user ? "/onboarding" : "/signup"} className="btn btn-secondary h-11 px-5 text-[15px]">
                  Add your organisation
                </Link>
              )}
            </div>
            <ul className="grid sm:grid-cols-3 gap-3 pt-2">
              {[
                ["Every rule explained", "Pass or fail, with the reason"],
                ["Sources shown", "Each entry links to its official page"],
                ["You stay in control", "Nothing is submitted for you"]
              ].map(([title, body]) => (
                <li key={title} className="border-l-2 border-[var(--stamp)] pl-3">
                  <div className="text-[14px] font-semibold text-[var(--ink)]">{title}</div>
                  <div className="text-[13px] text-[var(--ink-soft)]">{body}</div>
                </li>
              ))}
            </ul>
          </div>

          {/* Right: case file */}
          {featured ? (
            <div className="casefile" id="casefile">
              <div className="casefile-inner">
                <div className="casefile-top">
                  <div className="min-w-0">
                    <div className="casefile-label">
                      {hasOrg ? "Your case file" : "Example case file"}
                    </div>
                    <div className="casefile-title truncate">{hasOrg ? currentOrg.name : "Your organisation"}</div>
                  </div>
                  <SourceBadge source={featured.dataSource} />
                </div>

                <div className="mb-4">
                  <div className="text-[13px] text-[var(--ink-soft)]">Checked against</div>
                  <Link href={`/schemes/${featured.id}`} className="font-serif text-[18px] font-semibold text-[var(--ink)] hover:underline">
                    {featured.title}
                  </Link>
                  <VerificationLine scheme={featured} className="mt-1" />
                  {featuredReadiness && (
                    <div className="mt-3">
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="font-semibold text-[var(--ink)]">
                          Readiness · {featuredReadiness.met} of {featuredReadiness.total} requirements met
                        </span>
                        <span className="tabular text-[var(--ink-muted)]">{featuredReadiness.score}%</span>
                      </div>
                      <div className="meter mt-1" aria-hidden>
                        <span style={{ width: `${featuredReadiness.score}%`, background: featuredReadiness.ready ? "var(--verified)" : "var(--pending)" }} />
                      </div>
                    </div>
                  )}
                </div>

                {hasOrg && (
                  <div className="org-facts inset p-3">
                    <div>Entity<b>{currentOrg.entityType}</b></div>
                    <div>Turnover<b className="tabular">{formatINR(currentOrg.turnoverInr, true)}</b></div>
                    <div>Udyam<b>{currentOrg.udyamTier !== "None" ? currentOrg.udyamTier : "Not registered"}</b></div>
                    <div>State<b>{currentOrg.state}</b></div>
                  </div>
                )}

                <ul className="trace mt-2">
                  {checkedRules.map(rule => (
                    <li key={rule.id}>
                      <span className={rule.passed ? "mark yes" : "mark no"} aria-label={rule.passed ? "Passes" : "Fails"}>
                        {rule.passed ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                      </span>
                      <span className="trace-text">
                        <b>{rule.description}</b>
                        <span>{rule.reason}</span>
                      </span>
                    </li>
                  ))}
                  {uncheckedRules.map((rule, i) => (
                    <li key={i}>
                      <span className="mark unknown" aria-label="Not checked yet">?</span>
                      <span className="trace-text">
                        <b>{rule.description}</b>
                        <span>Not checked yet — add your organisation to see the result.</span>
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="stamp-row">
                  {hasOrg ? (
                    <>
                      <span className="stamp">{eligible.length} of {schemes.length} pass all rules</span>
                      <p className="text-[13px] text-[var(--ink-soft)] max-w-xs">
                        {fullyReady > 0 && `${fullyReady} ${fullyReady === 1 ? "is" : "are"} fully ready, with every mandatory document checked. `}
                        {eligible.length === 0
                          ? "Open a scheme to see which rule is blocking you."
                          : listedMaximum > 0
                            ? `Their listed maximums add up to ${formatINR(listedMaximum, true)} — a ceiling, not a forecast.`
                            : "None of these list a fixed amount."}
                      </p>
                    </>
                  ) : (
                    <>
                      <span className="stamp">{schemes.length} catalog entries</span>
                      <Link href={user ? "/onboarding" : "/signup"} className="btn btn-primary btn-sm">
                        Check my organisation <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="card card-pad text-center">
              <div className="font-serif text-[20px]">The catalog is empty</div>
              <p className="text-[14px] text-[var(--ink-soft)] mt-1">No catalog entries are loaded. Add entries in src/data/catalog.ts.</p>
            </div>
          )}
        </div>
      </section>

      {/* ---------- How it works ---------- */}
      <section className="border-t border-[var(--rule)] bg-[var(--surface)]">
        <div className="wrap py-16 md:py-20">
          <div className="max-w-2xl mb-10">
            <div className="eyebrow mb-2">How it works</div>
            <h2 className="text-[30px] md:text-[36px] leading-tight text-[var(--ink)]">
              A case file, not a dashboard
            </h2>
            <p className="text-[16px] text-[var(--ink-soft)] mt-3">
              A percentage tells you how close you are. A reasoning trace tells you what to do next — so every
              result in GrantPulse comes with the rule behind it.
            </p>
          </div>
          <div className="panel-grid">
            {STEPS.map((step, i) => (
              <Link key={step.title} href={step.href} className="panel interactive-card no-underline text-inherit group flex flex-col">
                <div className="flex items-center justify-between mb-5">
                  <span className="w-10 h-10 rounded-lg bg-[var(--paper)] border border-[var(--rule)] flex items-center justify-center text-[var(--stamp)]">
                    <step.icon className="w-5 h-5" />
                  </span>
                  <span className="text-[13px] font-semibold text-[var(--ink-muted)] tabular">0{i + 1}</span>
                </div>
                <h3 className="text-[20px] text-[var(--ink)] mb-2">{step.title}</h3>
                <p className="text-[14px] text-[var(--ink-soft)] leading-relaxed flex-1">{step.body}</p>
                <span className="mt-5 text-[14px] font-semibold text-[var(--ink)] flex items-center gap-1.5 group-hover:gap-2.5 transition-all">
                  {step.cta} <ArrowRight className="w-4 h-4" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- Honest limits ---------- */}
      <section className="wrap py-16">
        <div className="grid md:grid-cols-2 gap-6">
          <div className="card card-pad">
            <div className="label mb-3">What GrantPulse does</div>
            <ul className="space-y-2.5 text-[14px] text-[var(--ink)]">
              {[
                "Checks your profile against each scheme's listed eligibility rules",
                "Checks the format of registration numbers on your certificates",
                "Drafts a proposal from a template using your profile",
                "Tracks each application and logs spending after sanction"
              ].map(t => (
                <li key={t} className="flex gap-2.5"><Check className="w-4 h-4 mt-0.5 text-[var(--verified)] flex-shrink-0" />{t}</li>
              ))}
            </ul>
          </div>
          <div className="card card-pad">
            <div className="label mb-3">What it doesn&apos;t do</div>
            <ul className="space-y-2.5 text-[14px] text-[var(--ink)]">
              {[
                "Fetch live data from government or CSR portals",
                "Submit applications on your behalf",
                "Confirm registration numbers with the issuing authority",
                "Certify utilization — your signatory does that"
              ].map(t => (
                <li key={t} className="flex gap-2.5"><X className="w-4 h-4 mt-0.5 text-[var(--stamp)] flex-shrink-0" />{t}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
