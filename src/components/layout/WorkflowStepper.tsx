"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useApp } from "@/context/AppContext";
import { ApplicationState } from "@/lib/types";
import { Check, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS: { state: ApplicationState; label: string; href: string }[] = [
  { state: "Discovered", label: "Shortlisted", href: "/schemes" },
  { state: "Docs Verified", label: "Documents ready", href: "/documents" },
  { state: "Drafting", label: "Preparing", href: "/copilot" },
  { state: "Applied", label: "Submitted", href: "/pipeline" },
  { state: "Under Review", label: "Under review", href: "/pipeline" },
  { state: "Sanctioned", label: "Sanctioned", href: "/compliance" }
];

const WORKFLOW_ROUTES = ["/documents", "/schemes", "/pipeline", "/copilot", "/compliance", "/counterfactual"];

/**
 * Slim progress bar for the application the user is working on.
 * Only shown when there is at least one application; otherwise it stays out of the way.
 */
export function WorkflowStepper() {
  const pathname = usePathname();
  const { applications, schemes, currentOrg } = useApp();
  const [selectedId, setSelectedId] = useState<string>(() => {
    try {
      return localStorage.getItem("grantpulse_active_app_id") || "";
    } catch {
      return "";
    }
  });

  const onWorkflowRoute = WORKFLOW_ROUTES.some(r => pathname === r || pathname.startsWith(r + "/"));
  const orgApps = applications.filter(a => a.orgId === currentOrg.id);
  if (!onWorkflowRoute || orgApps.length === 0) return null;

  const app = orgApps.find(a => a.id === selectedId) || orgApps[0];
  const scheme = schemes.find(s => s.id === app.schemeId);
  const isRejected = app.currentState === "Rejected";
  const currentIndex = STEPS.findIndex(s => s.state === app.currentState);

  const select = (id: string) => {
    setSelectedId(id);
    try { localStorage.setItem("grantpulse_active_app_id", id); } catch {}
  };

  return (
    <div className="border-b border-[var(--rule)] bg-[var(--surface)] no-print">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-2.5 flex flex-col md:flex-row md:items-center gap-2 md:gap-6">
        <div className="flex items-center gap-2 min-w-0 md:max-w-[340px]">
          <span className="label whitespace-nowrap">Working on</span>
          {orgApps.length > 1 ? (
            <select
              value={app.id}
              onChange={e => select(e.target.value)}
              className="min-w-0 flex-1 h-8 rounded-md border border-[var(--rule-strong)] bg-[var(--surface)] px-2 text-[13px] font-semibold text-[var(--ink)] cursor-pointer"
            >
              {orgApps.map(a => (
                <option key={a.id} value={a.id}>
                  {schemes.find(s => s.id === a.schemeId)?.title || a.schemeId}
                </option>
              ))}
            </select>
          ) : (
            <span className="truncate text-[13px] font-semibold text-[var(--ink)]" title={scheme?.title}>
              {scheme?.title || app.schemeId}
            </span>
          )}
        </div>

        {isRejected ? (
          <div className="flex items-center gap-3 text-[13px]">
            <span className="pill pill-accent">Rejected</span>
            <Link href="/pipeline" className="link-quiet text-[13px]">Open tracker</Link>
          </div>
        ) : (
          <ol className="flex items-center gap-1 overflow-x-auto no-scrollbar text-[13px]" aria-label="Application progress">
            {STEPS.map((step, i) => {
              const done = i < currentIndex;
              const current = i === currentIndex;
              return (
                <li key={step.state} className="flex items-center gap-1 flex-shrink-0">
                  <Link
                    href={step.href}
                    aria-current={current ? "step" : undefined}
                    className={cn(
                      "flex items-center gap-1.5 px-2 py-1 rounded-md no-underline",
                      current ? "bg-[var(--ink)] text-[var(--paper-deep)] font-semibold" : done ? "text-[var(--verified)]" : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                    )}
                  >
                    {done ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <span className={cn("w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center", current ? "bg-[var(--paper-deep)] text-[var(--ink)]" : "border border-current")}>
                        {i + 1}
                      </span>
                    )}
                    {step.label}
                  </Link>
                  {i < STEPS.length - 1 && <ChevronRight className="w-3.5 h-3.5 text-[var(--rule-strong)]" />}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}
