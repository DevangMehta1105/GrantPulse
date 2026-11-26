"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isDemoId } from "@/lib/demo";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { Menu, X, ChevronDown, Check, Plus, LogOut, Building2, User, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const PRIMARY_NAV = [
  { href: "/schemes", label: "Schemes", match: (p: string) => p === "/schemes" || p.startsWith("/schemes/") },
  { href: "/csr-funders", label: "CSR funders", match: (p: string) => p === "/csr-funders" },
  { href: "/documents", label: "Documents", match: (p: string) => p === "/documents" },
  { href: "/pipeline", label: "Tracker", match: (p: string) => p === "/pipeline" }

];

const MORE_NAV = [
  { href: "/eligibility", label: "How rules are checked", desc: "Rule-by-rule explanation for each scheme" },
  { href: "/counterfactual", label: "What-if simulator", desc: "Which schemes open up with more registrations" },
  { href: "/review", label: "Review extracted rules", desc: "Approve rules taken from guideline PDFs" }

];

/** Closes menus on a click outside ALL of the given areas, or on Escape. */
function useOutsideClose(refs: React.RefObject<HTMLDivElement | null>[], onClose: () => void) {
  useEffect(() => {
    function handle(e: MouseEvent) {
      const inside = refs.some(r => r.current && r.current.contains(e.target as Node));
      if (!inside) onClose();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("mousedown", handle);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", handle);
      document.removeEventListener("keydown", onKey);
    };
  }, [refs, onClose]);
}

export function Header() {
  const pathname = usePathname();
  const { organizations, currentOrg, setCurrentOrgId } = useApp();
  const { user, logout } = useAuth();

  const [openMenu, setOpenMenu] = useState<null | "more" | "org" | "user">(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menusRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const close = React.useCallback(() => setOpenMenu(null), []);
  const menuAreas = React.useMemo(() => [menusRef, moreRef], []);
  useOutsideClose(menuAreas, close);

  // Close menus on navigation
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpenMenu(null);
    setDrawerOpen(false);
  }

  if (pathname === "/login" || pathname === "/signup" || pathname.startsWith("/auth/") || pathname === "/onboarding") {
    return null;
  }

  const isMoreActive = MORE_NAV.some(i => i.href === pathname);
  const hasOrg = organizations.length > 0 && !!currentOrg.id;
  const needsOnboarding = !!user && !user.onboardingCompleted;

  return (
    <>
      <header className="sticky top-0 z-40 bg-[var(--paper)]/90 backdrop-blur border-b border-[var(--rule)] no-print">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center gap-4">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2.5 no-underline text-[var(--ink)] flex-shrink-0">
            <span className="w-8 h-8 rounded-lg bg-[var(--ink)] text-[var(--paper-deep)] flex items-center justify-center font-serif text-[15px] font-semibold">
              G
            </span>
            <span className="font-serif text-[19px] font-semibold tracking-tight">GrantPulse</span>
          </Link>

          {/* Primary nav (desktop) */}
          <nav aria-label="Main" className="hidden lg:flex items-center gap-1 ml-4">
            {PRIMARY_NAV.map(item => {
              const active = item.match(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "px-3 py-2 rounded-lg text-[14px] font-medium no-underline",
                    active
                      ? "bg-[var(--surface)] text-[var(--ink)] shadow-[var(--shadow-card)] ring-1 ring-[var(--rule)]"
                      : "text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--paper-hover)]"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}

            <div className="relative" ref={moreRef}>
              <button
                type="button"
                aria-expanded={openMenu === "more"}
                onClick={() => setOpenMenu(openMenu === "more" ? null : "more")}
                className={cn(
                  "px-3 py-2 rounded-lg text-[14px] font-medium flex items-center gap-1 cursor-pointer",
                  isMoreActive ? "text-[var(--ink)]" : "text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--paper-hover)]"
                )}
              >
                More
                <ChevronDown className={cn("w-3.5 h-3.5 transition-transform", openMenu === "more" && "rotate-180")} />
              </button>
              {openMenu === "more" && (
                <div className="absolute left-0 top-[calc(100%+8px)] w-80 card p-2 shadow-[var(--shadow-pop)] animate-scaleUp">
                  {MORE_NAV.map(item => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="block px-3 py-2.5 rounded-lg no-underline hover:bg-[var(--paper)]"
                    >
                      <div className="text-[14px] font-semibold text-[var(--ink)]">{item.label}</div>
                      <div className="text-[13px] text-[var(--ink-soft)]">{item.desc}</div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </nav>

          {/* Right side */}
          <div className="ml-auto flex items-center gap-2" ref={menusRef}>
            {needsOnboarding && (
              <Link href="/onboarding" className="hidden md:inline-flex pill pill-warn no-underline h-8 px-3">
                <AlertCircle className="w-3.5 h-3.5" />
                Finish your profile
              </Link>
            )}

            {/* Organisation switcher */}
            <div className="relative">
              <button
                type="button"
                aria-expanded={openMenu === "org"}
                onClick={() => setOpenMenu(openMenu === "org" ? null : "org")}
                className="h-9 px-3 rounded-lg border border-[var(--rule-strong)] bg-[var(--surface)] hover:bg-[var(--paper-hover)] flex items-center gap-2 text-[13px] font-medium text-[var(--ink)] cursor-pointer max-w-[220px]"
              >
                <Building2 className="w-4 h-4 text-[var(--ink-soft)] flex-shrink-0" />
                <span className="truncate hidden sm:inline">{hasOrg ? currentOrg.name : "Add organisation"}</span>
                <ChevronDown className="w-3.5 h-3.5 text-[var(--ink-soft)] flex-shrink-0" />
              </button>
              {openMenu === "org" && (
                <div className="absolute right-0 top-[calc(100%+8px)] w-72 card p-2 shadow-[var(--shadow-pop)] animate-scaleUp">
                  <div className="px-2.5 pt-1 pb-2 label">Organisation</div>
                  <div className="max-h-64 overflow-y-auto">
                    {organizations.length === 0 && (
                      <p className="px-2.5 py-3 text-[13px] text-[var(--ink-soft)]">No organisation added yet.</p>
                    )}
                    {organizations.map(org => {
                      const isCurrent = org.id === currentOrg.id;
                      return (
                        <button
                          key={org.id}
                          type="button"
                          onClick={() => { setCurrentOrgId(org.id); setOpenMenu(null); }}
                          className={cn(
                            "w-full text-left px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 cursor-pointer",
                            isCurrent ? "bg-[var(--paper)]" : "hover:bg-[var(--paper)]"
                          )}
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-[14px] font-semibold text-[var(--ink)]">{org.name}</span>
                            <span className="block text-[12px] text-[var(--ink-soft)]">
                              {org.entityType} · {org.state}{isDemoId(org.id) && <span className="text-[var(--pending)] font-semibold"> · Synthetic demo</span>}
                            </span>
                          </span>
                          {isCurrent && <Check className="w-4 h-4 text-[var(--stamp)] flex-shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                  <div className="border-t border-[var(--rule)] mt-1 pt-1">
                    <Link href="/signup" className="px-2.5 py-2 rounded-lg flex items-center gap-2 text-[13px] font-semibold text-[var(--stamp)] no-underline hover:bg-[var(--paper)]">
                      <Plus className="w-4 h-4" /> Add organisation
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* User */}
            {user ? (
              <div className="relative hidden sm:block">
                <button
                  type="button"
                  aria-expanded={openMenu === "user"}
                  aria-label="Account menu"
                  onClick={() => setOpenMenu(openMenu === "user" ? null : "user")}
                  className="w-9 h-9 rounded-full bg-[var(--ink)] text-[var(--paper-deep)] text-[13px] font-semibold flex items-center justify-center cursor-pointer"
                >
                  {(user.name || user.email || "?").charAt(0).toUpperCase()}
                </button>
                {openMenu === "user" && (
                  <div className="absolute right-0 top-[calc(100%+8px)] w-64 card p-2 shadow-[var(--shadow-pop)] animate-scaleUp">
                    <div className="px-2.5 py-2 border-b border-[var(--rule)] mb-1">
                      <div className="text-[14px] font-semibold text-[var(--ink)] truncate">{user.name}</div>
                      <div className="text-[12px] text-[var(--ink-soft)] truncate">{user.email}</div>
                    </div>
                    {needsOnboarding && (
                      <Link href="/onboarding" className="block px-2.5 py-2 rounded-lg text-[13px] text-[var(--ink)] no-underline hover:bg-[var(--paper)]">
                        Finish your profile
                      </Link>
                    )}
                    <Link href="/documents" className="block px-2.5 py-2 rounded-lg text-[13px] text-[var(--ink)] no-underline hover:bg-[var(--paper)]">
                      Your documents
                    </Link>
                    <button
                      type="button"
                      onClick={() => { logout(); setOpenMenu(null); }}
                      className="w-full text-left px-2.5 py-2 rounded-lg text-[13px] text-[var(--stamp)] hover:bg-[var(--paper)] flex items-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" /> Sign out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link href="/login" className="btn btn-primary btn-sm hidden sm:inline-flex">
                Sign in
              </Link>
            )}

            {/* Mobile menu button */}
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden w-9 h-9 rounded-lg flex items-center justify-center hover:bg-[var(--paper-hover)] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-black/30 animate-fadeIn" onClick={() => setDrawerOpen(false)} />
          <div className="absolute right-0 top-0 bottom-0 w-[86%] max-w-sm bg-[var(--surface)] shadow-[var(--shadow-pop)] flex flex-col animate-fadeIn">
            <div className="h-16 px-4 flex items-center justify-between border-b border-[var(--rule)]">
              <span className="font-serif text-[19px] font-semibold">GrantPulse</span>
              <button type="button" aria-label="Close menu" onClick={() => setDrawerOpen(false)} className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-[var(--paper)] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav aria-label="Mobile" className="flex-1 overflow-y-auto p-3 space-y-1">
              {needsOnboarding && (
                <Link href="/onboarding" className="flex items-center gap-2 px-3 py-3 rounded-lg bg-[var(--pending-bg)] text-[var(--pending)] text-[14px] font-semibold no-underline mb-2">
                  <AlertCircle className="w-4 h-4" /> Finish your profile
                </Link>
              )}
              {[{ href: "/", label: "Home" }, ...PRIMARY_NAV, ...MORE_NAV].map(item => {
                const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href + "/"));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "block px-3 py-3 rounded-lg text-[15px] no-underline",
                      active ? "bg-[var(--paper)] font-semibold text-[var(--ink)]" : "text-[var(--ink-soft)] hover:bg-[var(--paper)]"
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[var(--rule)]">
              {user ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex items-center gap-2">
                    <User className="w-4 h-4 text-[var(--ink-soft)]" />
                    <span className="truncate text-[14px]">{user.email}</span>
                  </div>
                  <button type="button" onClick={() => { logout(); setDrawerOpen(false); }} className="btn btn-secondary btn-sm">
                    Sign out
                  </button>
                </div>
              ) : (
                <Link href="/login" className="btn btn-primary w-full">Sign in</Link>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
