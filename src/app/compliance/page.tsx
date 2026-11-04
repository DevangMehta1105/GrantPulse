"use client";

import React, { useState } from "react";
import { useApp } from "@/context/AppContext";
import { formatINR, formatDate } from "@/lib/utils";
import { ExpenseCategory } from "@/lib/types";
import { 
  Printer, 
  ScrollText, 
  ShieldCheck, 
  Building2, 
  Plus, 
  Receipt, 
  CheckCircle2, 
  AlertCircle,
  FileCheck2,
  TrendingDown,
  Layers,
  ArrowRight
} from "lucide-react";
import { cn } from "@/lib/utils";

// ILLUSTRATIVE budget split only. GFR 2017 does not prescribe these percentages: real
// budget heads and limits come from each sanction letter. Shown on screen as an example.
const CATEGORY_CAPS: Record<string, number> = {
  "Capital Equipment": 0.45,
  "Manpower & Salaries": 0.25,
  "Testing, Audits & Certification": 0.15,
  "Consumables & Supplies": 0.10,
  "Overheads / Admin": 0.05
};

export default function CompliancePage() {
  const { currentOrg, applications, schemes, expenses, addExpense } = useApp();

  const sanctionedApps = applications.filter(
    a => a.orgId === currentOrg?.id && (a.currentState === "Sanctioned" || a.sanctionedAmount)
  );

  // Scope all application selections to the current org to prevent cross-org expense logging
  const orgApps = applications.filter(a => a.orgId === currentOrg?.id);

  const [selectedAppId, setSelectedAppId] = useState<string>(
    sanctionedApps.length > 0 ? sanctionedApps[0].id : (orgApps[0]?.id || "")
  );

  // Applications load after first render, so fall back to a sanctioned one (the ledger's purpose) before any other.
  const activeApp = orgApps.find(a => a.id === selectedAppId) || sanctionedApps[0] || orgApps[0];
  const activeScheme = schemes.find(s => s.id === activeApp?.schemeId);

  const appExpenses = expenses.filter(e => e.applicationId === activeApp?.id);
  const totalUtilized = appExpenses.reduce((sum, e) => sum + e.amount, 0);
  // Only the amount the user recorded from the sanction letter. Never substitute a guess.
  const sanctionedAmount = activeApp?.sanctionedAmount || 0;
  const hasSanction = sanctionedAmount > 0;
  const unutilizedBalance = sanctionedAmount - totalUtilized;
  const sanctionRef = activeApp?.externalApplicationId || "";
  const expensesWithoutVoucher = appExpenses.filter(e => !e.invoiceUrl).length;

  // Form state
  const [newVendor, setNewVendor] = useState("");
  const [newAmount, setNewAmount] = useState("");
  const [newCategory, setNewCategory] = useState<ExpenseCategory>("Capital Equipment");
  const [newInvoiceNo, setNewInvoiceNo] = useState("");
  const [expenseAlert, setExpenseAlert] = useState<string | null>(null);

  // Category utilization calculation
  const getCategorySpent = (category: string) => {
    return appExpenses.filter(e => e.category === category).reduce((sum, e) => sum + e.amount, 0);
  };

  if (!applications || applications.length === 0) {
    return (
      <div className="page space-y-8">
        <div className="border-b border-[var(--rule)] pb-6">
          <div className="eyebrow mb-1">
            Utilization ledger
          </div>
          <h1 className="page-title">
            Spending &amp; utilization certificate
          </h1>
          <p className="page-lede mt-2">
            Track grant disbursements, enforce statutory category budget caps under General Financial Rules, and export formal Form GFR 12-A Utilization Certificates.
          </p>
        </div>

        <div className="bg-[var(--paper-deep)] border border-dashed border-[var(--rule)] rounded-lg p-16 text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-[var(--paper)] border border-[var(--rule)] flex items-center justify-center mx-auto text-[var(--stamp)]">
            <ScrollText className="w-8 h-8" />
          </div>
          <h3 className="text-xl font-serif font-bold text-[var(--ink)]">No Active Grant Applications or Sanctions</h3>
          <p className="text-sm text-[var(--ink-soft)] max-w-md mx-auto">
            Once you submit an application and receive a grant sanction, your GFR 12-A utilization ledger and category cap tracker will be initialized here.
          </p>
          <div className="pt-2">
            <a
              href="/schemes"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--ink)] hover:bg-[var(--ink-hover)] text-[var(--paper)] text-xs font-bold rounded transition-colors shadow-sm"
            >
              <span>EXPLORE SCHEMES &amp; APPLY</span>
              <ArrowRight className="w-4 h-4 text-[var(--stamp)]" />
            </a>
          </div>
        </div>
      </div>
    );
  }


  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVendor || !newAmount) return;

    const parsedAmt = parseFloat(newAmount);
    const categorySpent = getCategorySpent(newCategory);
    const categoryCap = (CATEGORY_CAPS[newCategory] || 0.3) * sanctionedAmount;

    const overHead = hasSanction && categorySpent + parsedAmt > categoryCap;
    if (overHead) {
      setExpenseAlert(`Note: this takes ${newCategory} above the illustrative ${formatINR(categoryCap, true)} head. Check the limit in your sanction letter.`);
    } else {
      setExpenseAlert(null);
    }

    addExpense({
      applicationId: activeApp.id,
      category: newCategory,
      amount: parsedAmt,
      invoiceNumber: newInvoiceNo || "Not recorded",
      vendorName: newVendor,
      // Voucher upload is not implemented yet, so no voucher is attached.
      invoiceUrl: "",
      isCompliant: false,
      complianceNotes: "No voucher attached. Not reviewed."
    });

    setNewVendor("");
    setNewAmount("");
    setNewInvoiceNo("");
  };

  return (
    <div className="page space-y-8">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--rule)] pb-6">
        <div>
          <div className="eyebrow mb-1">
            Utilization ledger
          </div>
          <h1 className="page-title">
            Spending &amp; utilization certificate
          </h1>
          <p className="page-lede mt-2">
            Record spending against a sanctioned grant and print a draft utilization certificate in the Form GFR 12-A layout. GrantPulse does not audit expenses: the draft must be checked and certified by your authorised signatory.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => window.print()}
            className="px-4 py-2.5 bg-[var(--ink)] hover:bg-[var(--ink-hover)] text-[var(--paper)] text-xs font-bold rounded flex items-center gap-2 transition-colors shadow-sm"
          >
            <Printer className="w-4 h-4 text-[var(--stamp)]" />
            <span>Print draft certificate</span>
          </button>
        </div>
      </div>

      {/* Application Selector Ribbon */}
      <div className="bg-[var(--paper-deep)] border border-[var(--rule)] rounded p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs text-xs">
        <div className="flex items-center gap-3">
          <span className="text-[var(--ink-soft)] font-semibold">Application:</span>
          <select
            value={activeApp?.id || ""}
            onChange={(e) => setSelectedAppId(e.target.value)}
            className="bg-[var(--paper)] border border-[var(--rule)] px-3 py-1.5 font-bold text-[var(--ink)] rounded focus:outline-none focus:ring-1 focus:ring-[var(--stamp)] cursor-pointer"
          >
            {orgApps.map(app => {
              const s = schemes.find(sch => sch.id === app.schemeId);
              return (
                <option key={app.id} value={app.id}>
                  {app.id} · {s?.title || app.schemeId} ({app.currentState})
                </option>
              );
            })}
          </select>
        </div>

        <div className="flex items-center gap-2 text-xs text-[var(--ink-soft)]">
          <Building2 className="w-4 h-4 text-[var(--stamp)]" />
          <span>Entity: <strong>{currentOrg.name}</strong></span>
        </div>
      </div>

      {!hasSanction && (
        <div className="p-4 bg-[var(--pending-bg)] border border-[var(--pending)] text-[var(--pending)] text-xs rounded flex items-start gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>
            No sanctioned amount is recorded for this application. Move it to &quot;Sanctioned&quot; on the{" "}
            <a href="/pipeline" className="underline font-bold">tracker</a> and enter the amount from your sanction letter.
            Balances and the draft certificate stay blank until then.
          </span>
        </div>
      )}

      {/* Metric Counters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-xs">
        <div className="bg-[var(--paper-deep)] border border-[var(--rule)] rounded p-5 space-y-1 shadow-xs">
          <span className="text-[11px] text-[var(--ink-soft)] font-bold ">Sanctioned Amount</span>
          <div className="text-2xl font-serif font-bold text-[var(--ink)]">{hasSanction ? formatINR(sanctionedAmount) : "Not recorded"}</div>
          <div className="text-xs text-[var(--ink-soft)]">Ref: {sanctionRef || "not recorded"}</div>
        </div>

        <div className="bg-[var(--paper-deep)] border border-[var(--rule)] rounded p-5 space-y-1 shadow-xs">
          <span className="text-[11px] text-[var(--ink-soft)] font-bold ">Recorded Spend</span>
          <div className="text-2xl font-serif font-bold text-[var(--ink)]">{formatINR(totalUtilized)}</div>
          <div className="text-xs text-[var(--ink-soft)]">
            {hasSanction ? `${((totalUtilized / sanctionedAmount) * 100).toFixed(1)}% of sanctioned amount` : "Sanctioned amount not recorded"}
          </div>
        </div>

        <div className="bg-[var(--paper-deep)] border border-[var(--rule)] rounded p-5 space-y-1 shadow-xs">
          <span className="text-[11px] text-[var(--ink-soft)] font-bold ">Unspent Balance</span>
          <div className="text-2xl font-serif font-bold text-[var(--pending)]">{hasSanction ? formatINR(unutilizedBalance) : "—"}</div>
          <div className={cn("text-xs font-bold", expensesWithoutVoucher > 0 ? "text-[var(--stamp)]" : "text-[var(--ink-soft)]")}>
            {appExpenses.length === 0
              ? "No expenses recorded"
              : `${expensesWithoutVoucher} of ${appExpenses.length} expenses have no voucher attached`}
          </div>
        </div>
      </div>

      {/* Category Cap Progress Bars */}
      <div className="bg-[var(--paper-deep)] border border-[var(--rule)] rounded p-6 space-y-4 shadow-xs">
        <div className="flex items-center justify-between border-b border-[var(--rule)]/60 pb-3">
          <h3 className="font-serif font-bold text-base text-[var(--ink)]">
            Spend by Budget Head
          </h3>
          <span className="text-[11px] text-[var(--pending)] font-bold">
            Illustrative split — not set by GFR. Use your sanction letter&apos;s heads.
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          {Object.entries(CATEGORY_CAPS).map(([category, ratio]) => {
            const capAmount = sanctionedAmount * ratio;
            const spent = getCategorySpent(category);
            const pct = capAmount > 0 ? Math.min(100, Math.round((spent / capAmount) * 100)) : 0;
            const isExceeded = capAmount > 0 && spent > capAmount;

            return (
              <div key={category} className="p-3.5 bg-[var(--paper)] rounded border border-[var(--rule)] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[var(--ink)] truncate max-w-[180px]">{category}</span>
                  <span className={isExceeded ? "text-[var(--stamp)] font-bold" : "text-[var(--ink-soft)]"}>
                    {hasSanction ? `${ratio * 100}% example (${formatINR(capAmount, true)})` : `${ratio * 100}% example`}
                  </span>
                </div>

                {/* Progress bar */}
                <div className="w-full h-1.5 bg-[var(--paper-deep)] rounded-full overflow-hidden border border-[var(--rule)]/40">
                  <div
                    className={cn(
                      "h-full transition-all duration-500",
                      isExceeded ? "bg-[var(--stamp)]" : pct > 75 ? "bg-[var(--pending)]" : "bg-[var(--verified)]"
                    )}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--ink-soft)]">Spent: {formatINR(spent)}</span>
                  <span className={cn("font-bold", isExceeded ? "text-[var(--stamp)]" : "text-[var(--verified)]")}>
                    {hasSanction ? `${pct}% of example head` : "—"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Two Column Layout: Ledger (Left) + Form GFR 12-A Certificate (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* LEFT: Expense Entry & Vouched Expenses Ledger */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* Add Expense Form */}
          <div className="bg-[var(--paper-deep)] border border-[var(--rule)] rounded p-6 space-y-4 text-xs shadow-xs">
            <h3 className="text-xs font-bold text-[var(--ink)] border-b border-[var(--rule)] pb-3 flex items-center gap-2">
              <Plus className="w-4 h-4 text-[var(--stamp)]" />
              <span>Record grant expense</span>
            </h3>

            {expenseAlert && (
              <div className="p-3 bg-[var(--pending-bg)] border border-[var(--pending)] text-[var(--pending)] text-xs rounded flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{expenseAlert}</span>
              </div>
            )}

            <form onSubmit={handleAddExpense} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[var(--ink)] font-bold mb-1 text-xs">Vendor / Payee Name:</label>
                <input
                  type="text"
                  value={newVendor}
                  onChange={(e) => setNewVendor(e.target.value)}
                  placeholder="e.g. Precision CNC Works Ltd"
                  className="w-full bg-[var(--paper)] border border-[var(--rule)] px-3 py-2 text-xs text-[var(--ink)] rounded focus:outline-none focus:ring-1 focus:ring-[var(--stamp)]"
                  required
                />
              </div>

              <div>
                <label className="block text-[var(--ink)] font-bold mb-1 text-xs">Invoice / Voucher No:</label>
                <input
                  type="text"
                  value={newInvoiceNo}
                  onChange={(e) => setNewInvoiceNo(e.target.value)}
                  placeholder="e.g. INV-2026-884"
                  className="w-full bg-[var(--paper)] border border-[var(--rule)] px-3 py-2 text-xs text-[var(--ink)] rounded focus:outline-none focus:ring-1 focus:ring-[var(--stamp)]"
                />
              </div>

              <div>
                <label className="block text-[var(--ink)] font-bold mb-1 text-xs">Budget head:</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as ExpenseCategory)}
                  className="w-full bg-[var(--paper)] border border-[var(--rule)] px-3 py-2 text-xs text-[var(--ink)] rounded focus:outline-none focus:ring-1 focus:ring-[var(--stamp)] cursor-pointer"
                >
                  {Object.keys(CATEGORY_CAPS).map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[var(--ink)] font-bold mb-1 text-xs">Amount (INR):</label>
                <input
                  type="number"
                  value={newAmount}
                  onChange={(e) => setNewAmount(e.target.value)}
                  placeholder="e.g. 150000"
                  className="w-full bg-[var(--paper)] border border-[var(--rule)] px-3 py-2 text-xs text-[var(--ink)] rounded focus:outline-none focus:ring-1 focus:ring-[var(--stamp)]"
                  required
                />
              </div>

              <div className="sm:col-span-2 pt-1">
                <button
                  type="submit"
                  className="w-full py-2.5 bg-[var(--ink)] hover:bg-[var(--ink-hover)] text-[var(--paper)] text-xs font-bold rounded flex items-center justify-center gap-2 transition-colors shadow-sm"
                >
                  <Receipt className="w-4 h-4 text-[var(--stamp)]" />
                  <span>Add expense</span>
                </button>
              </div>
            </form>
          </div>

          {/* Vouched Expense List */}
          <div className="bg-[var(--paper-deep)] border border-[var(--rule)] rounded p-6 space-y-4 text-xs shadow-xs">
            <div className="flex items-center justify-between border-b border-[var(--rule)] pb-3">
              <h3 className="text-xs font-bold text-[var(--ink)]">
                Recorded Expenses ({appExpenses.length} entries)
              </h3>
              <span className="text-xs text-[var(--ink-soft)] font-semibold">
                Total: {formatINR(totalUtilized)}
              </span>
            </div>

            <div className="space-y-3">
              {appExpenses.map(exp => (
                <div
                  key={exp.id}
                  className="p-4 bg-[var(--paper)] border border-[var(--rule)] hover:border-[var(--ink)] rounded flex items-center justify-between gap-3 text-xs transition-colors shadow-2xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 ">
                      <span className="font-bold text-sm text-[var(--ink)]">{exp.vendorName}</span>
                      <span className="font-mono text-[11px] text-[var(--stamp)] font-semibold bg-[var(--paper)] px-1.5 py-0.5 rounded border border-[var(--rule)]">
                        {exp.invoiceNumber}
                      </span>
                      {!exp.invoiceUrl && (
                        <span className="text-[11px] text-[var(--pending)] font-bold bg-[var(--pending-bg)] px-1.5 py-0.2 rounded border border-[var(--pending)]/30">
                          No voucher
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[var(--ink-soft)]">
                      {exp.category} · {formatDate(exp.timestamp)}
                    </div>
                  </div>

                  <div className="font-bold text-sm text-[var(--ink)]">
                    {formatINR(exp.amount)}
                  </div>
                </div>
              ))}

              {appExpenses.length === 0 && (
                <div className="p-8 border border-dashed border-[var(--rule)] rounded text-center text-xs text-[var(--ink-soft)]">
                  No expenses recorded for this application yet.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT: DRAFT utilization certificate in the Form GFR 12-A layout */}
        <div className="lg:col-span-5 relative bg-[var(--paper)] border-2 border-dashed border-[var(--ink)] rounded p-8 space-y-6 text-xs shadow-xl font-serif overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="text-5xl font-bold text-[var(--stamp)]/15 -rotate-12 select-none">DRAFT</span>
          </div>
          <div className="p-3 bg-[var(--pending-bg)] border border-[var(--pending)]/40 rounded text-[10.5px] text-[var(--pending)] leading-relaxed">
            Draft generated from figures you entered. It is not a certificate until your authorised signatory
            (and an auditor, where your sanction requires one) checks and signs it. Confirm the current Form GFR 12-A
            wording and any format your sanctioning authority requires.
          </div>
          <div className="text-center border-b border-[var(--rule)] pb-4 space-y-1">
            <span className="text-xs text-[var(--stamp)] font-bold block">
              FORM GFR 12-A
            </span>
            <h4 className="font-bold serif text-lg text-[var(--ink)]">
              UTILIZATION CERTIFICATE (DRAFT)
            </h4>
            <p className="text-xs text-[var(--ink-soft)]">
              [See Rule 238 (1) of General Financial Rules, 2017]
            </p>
          </div>

          <div className="space-y-4 text-[var(--ink)] leading-relaxed text-[13px] font-serif">
            <p>
              1. Certified that out of <b className="font-bold">{hasSanction ? formatINR(sanctionedAmount) : "[sanctioned amount not recorded]"}</b> grants-in-aid sanctioned during the financial year in favour of <b className="font-bold">{currentOrg.name}</b> under Letter No. <b className="font-bold text-[var(--stamp)]">{sanctionRef || "[letter no. not recorded]"}</b>.
            </p>

            <p>
              2. A sum of <b className="font-bold text-[var(--verified)]">{formatINR(totalUtilized)}</b> has been utilized for the purpose of <b className="font-bold">{activeScheme?.title || "[scheme not found]"}</b> for which it was sanctioned, leaving an unutilized balance of <b className="font-bold text-[var(--pending)]">{hasSanction ? formatINR(unutilizedBalance) : "[not computable]"}</b>.
            </p>

            <p>
              3. Certified that I have satisfied myself that the conditions on which the grant was sanctioned have been duly fulfilled and that I have exercised proper checks to ensure that the money was actually utilized for the purpose for which it was sanctioned.
            </p>
          </div>

          {/* Statutory Sign-off block */}
          <div className="pt-8 border-t border-[var(--rule)] flex items-end justify-between text-xs text-[var(--ink-soft)]">
            <div className="space-y-0.5">
              <div>Date: {new Date().toLocaleDateString("en-IN")}</div>
              <div>Place: {currentOrg.state}, India</div>
              <div>Org: {currentOrg.name}</div>
            </div>

            <div className="text-right space-y-1">
              <div className="w-32 border-b border-[var(--ink)] mb-1"></div>
              <div className="font-bold text-[var(--ink)]">Authorized Signatory</div>
              <div className="text-[11px] text-[var(--ink-soft)]">Signature, name &amp; seal</div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
