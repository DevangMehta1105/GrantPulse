"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { KanbanBoard } from "@/components/kanban/KanbanBoard";
import { useApp } from "@/context/AppContext";

export default function PipelinePage() {
  const { applications } = useApp();

  return (
    <div className="page space-y-6">
      <div className="border-b border-[var(--rule)] pb-5">
        <div className="eyebrow mb-1">
          Tracker
        </div>
        <h1 className="page-title">
          Your applications
        </h1>
        <p className="page-lede mt-2">
          Track each application from shortlist to sanction. GrantPulse does not submit applications; you submit on the official portal and record the outcome here. Each status change is kept in a hash-linked history.
        </p>
      </div>

      <KanbanBoard />

      {/* Lifecycle Flow Action Banner */}
      <div className="mt-8 p-5 bg-[var(--paper)] border border-[var(--ink)]/20 rounded-xl flex flex-col md:flex-row items-center justify-between gap-4 ">
        {applications.length > 0 ? (
          <>
            <div className="space-y-1 text-center md:text-left">
              <div className="text-[11px] text-[var(--stamp)] font-bold flex items-center justify-center md:justify-start gap-1.5">
                <span>Active Application in Pipeline</span>
                <span>&rarr;</span>
              </div>
              <div className="font-serif font-bold text-base text-[var(--ink)]">
                Are your documents ready?
              </div>
              <p className="text-xs text-[var(--ink-soft)]">
                Check that every registration the scheme asks for is uploaded and valid before you apply on the official portal.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <Link
                href="/documents"
                className="px-5 py-2.5 bg-[var(--ink)] hover:bg-[var(--ink-hover)] text-[var(--paper)] text-xs font-bold rounded-lg transition-all shadow-sm flex items-center gap-2"
              >
                <span>Open documents</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </>
        ) : (
          <>
            <div className="space-y-1 text-center md:text-left">
              <div className="text-[11px] text-[var(--stamp)] font-bold flex items-center justify-center md:justify-start gap-1.5">
                <span>Pipeline Idle</span>
                <span>&rarr;</span>
              </div>
              <div className="font-serif font-bold text-base text-[var(--ink)]">
                No applications being prepared yet
              </div>
              <p className="text-xs text-[var(--ink-soft)]">
                Open a scheme from the catalog and choose &quot;Prepare application&quot; to add it here.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <Link
                href="/schemes"
                className="px-5 py-2.5 bg-[var(--ink)] hover:bg-[var(--ink-hover)] text-[var(--paper)] text-xs font-bold rounded-lg transition-all shadow-sm flex items-center gap-2"
              >
                <span>Browse the scheme catalog</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
