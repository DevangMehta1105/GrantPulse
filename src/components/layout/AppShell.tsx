"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Header } from "./Header";
import { WorkflowStepper } from "./WorkflowStepper";
import { useAuth } from "@/context/AuthContext";
import { useApp } from "@/context/AppContext";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";

const PROTECTED_ROUTES = [
  "/pipeline",
  "/documents",
  "/compliance",
  "/copilot",
  "/counterfactual",
  "/ingestion",
  "/onboarding"
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { cloudError } = useApp();

  const isAuthRoute = pathname === "/login" || pathname === "/signup" || pathname.startsWith("/auth/") || pathname === "/onboarding";

  // Client-side authentication guard for protected internal routes
  useEffect(() => {
    if (!isLoading && !user) {
      const isProtected = PROTECTED_ROUTES.some(route => pathname === route || pathname.startsWith(route + "/"));
      if (isProtected) {
        router.replace(`/login?redirect=${encodeURIComponent(pathname)}`);
      }
    }
  }, [user, isLoading, pathname, router]);

  // Auth pages are 100% isolated: NO app navbar, NO global footer, NO dashboard links
  if (isAuthRoute) {
    return (
      <main className="min-h-screen bg-[var(--paper)] flex flex-col justify-center">
        {children}
      </main>
    );
  }

  // If user is accessing a protected route without being authenticated, block access
  const isProtected = PROTECTED_ROUTES.some(route => pathname === route || pathname.startsWith(route + "/"));
  if (!isLoading && !user && isProtected) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--paper)] text-xs text-[var(--ink-soft)]">
        Please sign in to continue. Redirecting…
      </div>
    );
  }

  return (
    <>
      <Header />
      {cloudError && (
        <div role="status" className="border-b border-[var(--pending)]/30 bg-[var(--pending-bg)] no-print">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-2 flex items-start gap-2 text-[13px] text-[var(--pending)]">
            <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <span>
              <b>Database unavailable.</b> Showing the built-in catalog and data saved in this browser only.
              <span className="opacity-75"> ({cloudError})</span>
            </span>
          </div>
        </div>
      )}
      <WorkflowStepper />
      <main key={pathname} className="flex-1 animate-fadeInUp">
        {children}
      </main>
      <footer className="border-t border-[var(--rule)] bg-[var(--surface)] no-print">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 grid gap-8 md:grid-cols-[1.4fr_1fr_1fr]">
          <div className="space-y-2">
            <div className="font-serif text-[18px] font-semibold text-[var(--ink)]">GrantPulse</div>
            <p className="text-[13px] text-[var(--ink-soft)] max-w-sm">
              Readiness checks for Indian MSME &amp; NGO grant applications. Curated catalog, no live portal data,
              and nothing is submitted on your behalf.
            </p>
          </div>
          <nav aria-label="Footer: workspace" className="space-y-2 text-[14px]">
            <div className="label">Workspace</div>
            {[["/schemes", "Schemes"], ["/documents", "Documents"], ["/pipeline", "Tracker"], ["/copilot", "Proposal drafts"], ["/compliance", "Utilization ledger"]].map(([href, label]) => (
              <Link key={href} href={href} className="block text-[var(--ink-soft)] hover:text-[var(--ink)] no-underline">{label}</Link>
            ))}
          </nav>
          <nav aria-label="Footer: about the data" className="space-y-2 text-[14px]">
            <div className="label">About the data</div>
            {[["/ingestion", "Catalog & data sources"], ["/eligibility", "How rules are checked"], ["/counterfactual", "What-if simulator"]].map(([href, label]) => (
              <Link key={href} href={href} className="block text-[var(--ink-soft)] hover:text-[var(--ink)] no-underline">{label}</Link>
            ))}
          </nav>
        </div>
      </footer>
    </>
  );
}
