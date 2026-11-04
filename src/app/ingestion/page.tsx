"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, XCircle, RefreshCw, ShieldCheck, Upload, Info, ExternalLink } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { CATALOG, CATALOG_VERSION } from "@/data/catalog";
import { SourceBadge, VerificationLine } from "@/components/provenance/SourceBadge";
import { formatFunding } from "@/lib/utils";
import { DataSource, Scheme } from "@/lib/types";

interface ImportRowError {
  rowNumber: number;
  field: string;
  message: string;
  title?: string;
}

// Placeholder example only — not a real scheme.
const SAMPLE_CUSTOM_JSON = JSON.stringify(
  [
    {
      title: "SAMPLE — Example State Innovation Grant",
      ministryOrFunder: "SAMPLE — Example Department",
      description: "Placeholder row showing the import format. Replace with a real scheme copied from its official guidelines.",
      grantType: "Equity-free Grant",
      maxFundingAmount: 0,
      deadline: "Not stated",
      sector: "Example sector",
      eligibility: "Requires GSTIN and Udyam registration.",
      officialPortalUrl: "https://example.org"
    }
  ],
  null,
  2
);

const SOURCE_LEGEND: { source: DataSource; text: string }[] = [
  { source: "curated_catalog", text: "Typed in by hand from official guidelines. Not fetched live. Check the linked source." },
  { source: "uploaded_file", text: "Imported from a CSV/JSON file a user supplied. Not checked by GrantPulse." },
  { source: "live_sandbox", text: "Returned by the government e-invoice sandbox (test data only). Not connected yet." },
  { source: "synthetic_demo", text: "Made-up data for demos and tests, including old fixture entries. Not real." }
];

export default function CatalogPage() {
  const { schemes, batchAddSchemes } = useApp();
  const catalogIds = new Set(CATALOG.schemes.map(s => s.id));
  const otherSchemes = schemes.filter(s => !catalogIds.has(s.id));
  const verifiedCount = CATALOG.schemes.filter(s => s.provenance.lastVerifiedAt).length;

  const [fileContent, setFileContent] = useState("");
  const [importFormat, setImportFormat] = useState<"json" | "csv">("json");
  const [isImporting, setIsImporting] = useState(false);
  const [importStatus, setImportStatus] = useState<{
    valid: number;
    errors: ImportRowError[];
    persistence?: { attempted: boolean; ok: boolean; error?: string };
    requestError?: string;
  } | null>(null);

  const handleProcessImport = async () => {
    if (!fileContent.trim()) return;
    setIsImporting(true);
    setImportStatus(null);
    try {
      const res = await fetch("/api/ingestion/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: fileContent, format: importFormat })
      });
      const data = await res.json();
      if (!res.ok) {
        setImportStatus({ valid: 0, errors: [], requestError: data.error || `Request failed (${res.status})` });
        return;
      }
      setImportStatus({ valid: data.validSchemes?.length || 0, errors: data.errors || [], persistence: data.persistence });
      const imported: Scheme[] = data.validSchemes || [];
      if (imported.length > 0) batchAddSchemes(imported);
    } catch (err: unknown) {
      setImportStatus({ valid: 0, errors: [], requestError: err instanceof Error ? err.message : String(err) });
    } finally {
      setIsImporting(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFormat(file.name.toLowerCase().endsWith(".csv") ? "csv" : "json");
    const reader = new FileReader();
    reader.onload = (event) => setFileContent((event.target?.result as string) || "");
    reader.readAsText(file);
  };

  return (
    <div className="page space-y-8">
      {/* Header */}
      <div className="border-b border-[var(--rule)] pb-6 space-y-2">
        <div className="text-xs text-[var(--stamp)] font-semibold">
          Data Sources · Catalog version {CATALOG_VERSION}
        </div>
        <h1 className="page-title">Where the data comes from</h1>
        <p className="text-sm text-[var(--ink-soft)] max-w-3xl leading-relaxed">
          Indian government and CSR portals publish no public scheme APIs and block automated access, so GrantPulse does
          not crawl them. Scheme data is a small, hand-curated catalog kept in the code
          (<code className="font-mono text-[13px]">src/data/catalog.ts</code>), plus any files you import. Every record shows
          where it came from.
        </p>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
        {[
          ["Catalog entries", String(CATALOG.schemes.length)],
          ["Verified against source", `${verifiedCount} of ${CATALOG.schemes.length}`],
          ["Imported / other records", String(otherSchemes.length)],
          ["Live crawlers", "0"]
        ].map(([label, value]) => (
          <div key={label} className="bg-[var(--paper-deep)] border border-[var(--rule)] rounded p-4">
            <div className="text-[11px] text-[var(--ink-soft)] font-bold">{label}</div>
            <div className="text-2xl font-serif font-bold text-[var(--ink)] mt-1">{value}</div>
          </div>
        ))}
      </div>

      {verifiedCount < CATALOG.schemes.length && (
        <div className="p-4 bg-[var(--pending-bg)] border border-[var(--pending)] text-[var(--pending)] text-xs rounded flex items-start gap-2">
          <Info className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>
            {CATALOG.schemes.length - verifiedCount} catalog entries have not been checked against their official source yet.
            To verify one, compare it with the linked page, correct it in <code className="font-mono">src/data/catalog.ts</code>, then set
            <code className="font-mono"> lastVerifiedAt</code> and <code className="font-mono">verifiedBy</code>.
          </span>
        </div>
      )}

      {/* Legend */}
      <div className="bg-[var(--paper-deep)] border border-[var(--rule)] rounded p-5 space-y-3">
        <h2 className="text-xs font-bold text-[var(--ink)]">What the source labels mean</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {SOURCE_LEGEND.map(({ source, text }) => (
            <div key={source} className="flex items-start gap-2 text-xs text-[var(--ink-soft)]">
              <SourceBadge source={source} />
              <span>{text}</span>
            </div>
          ))}
        </div>
        <div className="text-xs text-[var(--ink-soft)] pt-2 border-t border-[var(--rule)]/60">
          NIC e-invoice sandbox: <b className="text-[var(--stamp)]">not connected</b>. No live government data is used anywhere in the app yet.
        </div>
      </div>

      {/* Rejected catalog entries */}
      {CATALOG.rejected.length > 0 && (
        <div className="p-4 bg-red-50 border border-red-200 rounded text-xs text-red-800 space-y-1">
          <div className="font-bold">Catalog entries that failed validation (not shown elsewhere):</div>
          {CATALOG.rejected.map(r => (
            <div key={r.title}>• {r.title}: {r.errors.join("; ")}</div>
          ))}
        </div>
      )}

      {/* Catalog list */}
      <div className="space-y-3">
        <h2 className="font-serif font-bold text-lg text-[var(--ink)]">Curated catalog</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {CATALOG.schemes.map(s => (
            <div key={s.id} className="bg-[var(--paper-deep)] border border-[var(--rule)] rounded p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <SourceBadge source={s.dataSource} />
                <span className="text-xs text-[var(--ink-soft)]">{formatFunding(s.maxFundingAmount, true)}</span>
              </div>
              <Link href={`/schemes/${s.id}`} className="block font-serif font-bold text-sm text-[var(--ink)] hover:underline">
                {s.title}
              </Link>
              <div className="text-xs text-[var(--ink-soft)]">{s.ministryOrFunder}</div>
              <VerificationLine scheme={s} />
              {s.provenance.notes && <p className="text-xs text-[var(--ink-soft)] leading-relaxed">{s.provenance.notes}</p>}
            </div>
          ))}
        </div>
      </div>

      {/* Other records */}
      {otherSchemes.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-serif font-bold text-lg text-[var(--ink)]">Imported and legacy records</h2>
          <div className="space-y-2">
            {otherSchemes.map(s => (
              <div key={s.id} className="bg-[var(--paper-deep)] border border-[var(--rule)] rounded p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <SourceBadge source={s.dataSource} />
                  <Link href={`/schemes/${s.id}`} className="font-serif font-bold text-sm text-[var(--ink)] hover:underline truncate">
                    {s.title}
                  </Link>
                </div>
                {s.provenance?.notes && <span className="text-xs text-[var(--ink-soft)] sm:max-w-md">{s.provenance.notes}</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Import */}
      <div className="bg-[var(--paper-deep)] border border-[var(--rule)] rounded p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-serif font-bold text-lg text-[var(--ink)]">Import schemes from a file</h2>
            <p className="text-xs text-[var(--ink-soft)] max-w-2xl">
              Rows need at least a title and a funder. Missing amounts and deadlines are left as &quot;not stated&quot;; nothing
              is guessed. Eligibility rules written as plain text are inferred by keyword matching, so review them after import.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => { setFileContent(SAMPLE_CUSTOM_JSON); setImportFormat("json"); }}
              className="px-3 py-1.5 text-xs border border-[var(--rule)] bg-[var(--paper)] rounded hover:border-[var(--ink)]"
            >
              Show format example
            </button>
            <label className="cursor-pointer px-3 py-1.5 text-xs bg-[var(--ink)] text-[var(--paper)] rounded flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" />
              <span>Choose file (.json, .csv)</span>
              <input type="file" accept=".json,.csv" className="hidden" onChange={handleFileUpload} />
            </label>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs text-[var(--ink-soft)]">
          {(["json", "csv"] as const).map(fmt => (
            <label key={fmt} className="flex items-center gap-1 cursor-pointer">
              <input type="radio" name="format" checked={importFormat === fmt} onChange={() => setImportFormat(fmt)} />
              <span>{fmt.toUpperCase()}</span>
            </label>
          ))}
        </div>

        <textarea
          value={fileContent}
          onChange={(e) => setFileContent(e.target.value)}
          rows={10}
          placeholder={importFormat === "json" ? '[{ "title": "...", "ministryOrFunder": "...", ... }]' : "title,ministry,maxFundingAmount,deadline,sector,eligibility"}
          className="w-full p-3 bg-[var(--paper)] text-[var(--ink)] text-xs border border-[var(--rule)] rounded focus:outline-none focus:ring-1 focus:ring-[var(--stamp)]"
        />

        {importStatus && (
          <div className={`p-4 rounded border text-xs space-y-1 ${importStatus.valid > 0 ? "bg-[var(--verified-bg)] border-[var(--verified)]/40 text-[var(--ink)]" : "bg-red-50 border-red-200 text-red-900"}`}>
            <div className="flex items-center gap-2 font-bold">
              {importStatus.valid > 0 ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
              <span>
                {importStatus.requestError
                  ? `Import failed: ${importStatus.requestError}`
                  : `${importStatus.valid} imported, ${importStatus.errors.length} rejected.`}
              </span>
            </div>
            {importStatus.persistence?.attempted && !importStatus.persistence.ok && (
              <div className="text-red-700">
                Not saved to the database: {importStatus.persistence.error}. The imported rows are kept in this browser only.
              </div>
            )}
            {importStatus.persistence && !importStatus.persistence.attempted && importStatus.valid > 0 && (
              <div className="text-[var(--ink-soft)]">Database not configured: imported rows are kept in this browser only.</div>
            )}
            {importStatus.errors.map((err, idx) => (
              <div key={idx} className="text-red-700">
                • Row {err.rowNumber} [{err.field}]: {err.message} {err.title ? `(${err.title})` : ""}
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleProcessImport}
            disabled={isImporting || !fileContent.trim()}
            className="px-5 py-2.5 bg-[var(--ink)] text-[var(--paper)] text-xs font-bold rounded disabled:opacity-50 flex items-center gap-2"
          >
            {isImporting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            <span>{isImporting ? "Validating..." : "VALIDATE & IMPORT"}</span>
          </button>
        </div>
      </div>

      <div className="text-xs text-[var(--ink-soft)] flex items-center gap-1">
        <ExternalLink className="w-3.5 h-3.5" />
        <span>Machine-readable status: <a className="underline" href="/api/ingestion/status">/api/ingestion/status</a></span>
      </div>
    </div>
  );
}
