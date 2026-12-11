"use client";

import React from "react";
import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { cn } from "@/lib/utils";

/**
 * One click loads three SYNTHETIC organisations with checked sample documents, for demos.
 * They live in this browser only and can be removed without touching real data.
 */
export function DemoDataCard({ className }: { className?: string }) {
  const { hasDemoData, loadDemoData, removeDemoData } = useApp();
  return (
    <div className={cn("card card-pad flex flex-col sm:flex-row sm:items-center justify-between gap-4", className)}>
      <div className="flex items-start gap-3">
        <FlaskConical className="w-5 h-5 text-[var(--pending)] mt-0.5 flex-shrink-0" />
        <div>
          <div className="font-semibold text-[var(--ink)] flex flex-wrap items-center gap-2">
            Demo organisations <span className="pill pill-warn">Synthetic demo</span>
          </div>
          <p className="text-[14px] text-[var(--ink-soft)] mt-0.5">
            {hasDemoData
              ? "Loaded: Asha Vidya Trust (expired 80G), Sunrise Precision Components (GST with another PAN), and GreenTrace Carbon Foundation (carbon-footprinting NGO with partial uploads). Switch between them in the organisation menu."
              : "Load three made-up organisations with sample documents already checked: two NGOs (including a carbon-footprinting NGO with partial uploads and an expired 80G) and an MSME with a PAN mismatch. Kept in this browser only."}
          </p>
        </div>
      </div>
      <div className="flex gap-2 flex-shrink-0">
        {hasDemoData ? (
          <>
            <Link href="/schemes" className="btn btn-primary btn-sm">See readiness</Link>
            <button type="button" className="btn btn-secondary btn-sm" onClick={removeDemoData}>Remove demo data</button>
          </>
        ) : (
          <button type="button" className="btn btn-primary btn-sm" onClick={loadDemoData}>Load demo organisations</button>
        )}
      </div>
    </div>
  );
}
