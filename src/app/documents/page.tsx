"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useApp } from "@/context/AppContext";
import { DocumentType, UserDocument } from "@/lib/types";
import { INDIAN_REG_REGEXES, validateDocumentOcr } from "@/lib/ocr/validator";
import { formatDate, cn } from "@/lib/utils";
import { SourceBadge } from "@/components/provenance/SourceBadge";
import { analyzeDocument, DOC_TYPE_LABELS, type CheckedDocType, type DocAnalysis, type DocStatus, type OtherDocs } from "@/lib/docs/analyze";
import type { CheckResult } from "@/lib/docs/checks";
import type { RecheckChange } from "@/lib/docs/recheck";

const usableStatus = (s: DocStatus) => s === "valid" || s === "expiring";
const describeChanges = (changes: RecheckChange[]) =>
  changes.map(c => `${c.label} ${c.from ? `${c.from} → ` : "now "}${c.to}`).join("; ");
import { readDocumentFile, ACCEPTED_FILE_TYPES, type ReadResult } from "@/lib/docs/read-file";
import { makeSampleText, SAMPLE_VARIANT_LABELS, type SampleVariant } from "@/lib/docs/samples";
import {
  Upload, ShieldCheck, XCircle, CheckCircle2, AlertTriangle, X, Sparkles, ArrowRight,
  RefreshCw, Building2, Eye, Trash2, ChevronDown
} from "lucide-react";

const CHECKED_TYPES = Object.keys(DOC_TYPE_LABELS) as CheckedDocType[];
const isChecked = (t: string): t is CheckedDocType => (CHECKED_TYPES as string[]).includes(t);

/** Types without offline checks: only a number-format check on typed text. */
const OTHER_TYPES: Partial<Record<DocumentType, string>> = {
  FCRA_CERTIFICATE: "FCRA registration",
  NGO_DARPAN_CERTIFICATE: "NGO Darpan ID",
  AUDITED_FINANCIALS: "Audited financials",
  PROJECT_PROPOSAL: "Project proposal"
};

const typeLabel = (t: string) => (isChecked(t) ? DOC_TYPE_LABELS[t] : OTHER_TYPES[t as DocumentType] ?? t.replace(/_/g, " "));

type TextSource = NonNullable<UserDocument["textSource"]>;
const TEXT_SOURCE_LABEL: Record<TextSource, string> = {
  pdf_text_layer: "Read from PDF text",
  ocr: "Read with OCR",
  extracted_from_text_file: "Read from text file",
  typed_by_user: "Typed or edited by user",
  synthetic_demo: "Synthetic sample"
};

const STATUS_STYLE: Record<DocStatus, { label: string; cls: string }> = {
  valid: { label: "Checks passed", cls: "bg-[var(--verified-bg)] text-[var(--verified)] border-[var(--verified)]/30" },
  expiring: { label: "Expiring soon", cls: "bg-[var(--pending-bg)] text-[var(--pending)] border-[var(--pending)]/30" },
  mismatch: { label: "Problems found", cls: "bg-[var(--stamp-bg)] text-[var(--stamp)] border-[var(--stamp)]/30" },
  expired: { label: "Expired", cls: "bg-[var(--stamp-bg)] text-[var(--stamp)] border-[var(--stamp)]/30" },
  unreadable: { label: "Could not read", cls: "bg-[var(--paper)] text-[var(--ink-soft)] border-[var(--rule)]" }
};

function docStatusOf(doc: UserDocument): DocStatus | null {
  return doc.ocrExtractedData?.docStatus ?? null;
}

function StatusPill({ status }: { status: DocStatus }) {
  const s = STATUS_STYLE[status];
  return <span className={cn("px-2 py-0.5 rounded text-[11px] font-bold border", s.cls)}>{s.label}</span>;
}

function CheckList({ checks }: { checks: CheckResult[] }) {
  return (
    <ul className="space-y-1.5">
      {checks.map((c, i) => (
        <li key={`${c.id}-${i}`} className="flex gap-2 text-xs leading-snug">
          {c.status === "pass" && <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-[var(--verified)]" />}
          {c.status === "warn" && <AlertTriangle className="w-4 h-4 flex-shrink-0 text-[var(--pending)]" />}
          {c.status === "fail" && <XCircle className="w-4 h-4 flex-shrink-0 text-[var(--stamp)]" />}
          <span>
            <span className="font-semibold text-[var(--ink)]">{c.label}.</span>{" "}
            <span className="text-[var(--ink-soft)]">{c.detail}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function DocumentsPage() {
  const { documents, currentOrg, addDocument, deleteDocument, recheckOrgDocuments, schemes, getOrgDocumentReadiness } = useApp();

  const [typeChoice, setTypeChoice] = useState<"AUTO" | DocumentType>("AUTO");
  const [fileName, setFileName] = useState("");
  const [fileSize, setFileSize] = useState(0);
  const [text, setText] = useState("");
  const [textSource, setTextSource] = useState<TextSource>("typed_by_user");
  const [readInfo, setReadInfo] = useState<ReadResult | null>(null);
  const [progress, setProgress] = useState<{ message: string; fraction?: number } | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [showText, setShowText] = useState(false);
  const [sampleVariant, setSampleVariant] = useState<SampleVariant>("valid");
  const [alert, setAlert] = useState<{ ok: boolean; message: string } | null>(null);
  const [inspect, setInspect] = useState<UserDocument | null>(null);

  const hasOrg = !!currentOrg.id;
  const orgDocs = documents.filter(d => d.orgId === currentOrg.id);
  const org = { name: currentOrg.name, entityType: currentOrg.entityType, state: currentOrg.state };

  const others: OtherDocs = useMemo(() => ({
    pan: orgDocs.find(d => d.docType === "PAN_CARD")?.ocrExtractedData?.extractedId,
    gstin: orgDocs.find(d => d.docType === "GSTIN_CERTIFICATE")?.ocrExtractedData?.extractedId
  }), [orgDocs]);

  // Re-run the checks whenever the text, chosen type or organisation changes. It is fast and offline.
  const analysis: DocAnalysis | null = useMemo(() => {
    if (!text.trim() || !hasOrg) return null;
    if (typeChoice !== "AUTO" && !isChecked(typeChoice)) return null;
    return analyzeDocument(text, org, others, typeChoice === "AUTO" ? undefined : typeChoice);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, typeChoice, hasOrg, currentOrg.name, currentOrg.entityType, currentOrg.state, others]);

  const otherTypeCheck = typeChoice !== "AUTO" && !isChecked(typeChoice) && text.trim()
    ? validateDocumentOcr(typeChoice, text)
    : null;

  const reset = () => {
    setText(""); setFileName(""); setFileSize(0); setReadInfo(null); setReadError(null);
    setTextSource("typed_by_user"); setShowText(false);
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    reset();
    setAlert(null);
    setFileName(file.name);
    setFileSize(file.size);
    try {
      const result = await readDocumentFile(file, (message, fraction) => setProgress({ message, fraction }));
      setReadInfo(result);
      setText(result.text);
      setTextSource(result.method);
      if (!result.text.trim()) setReadError("No text could be read from this file.");
    } catch (err) {
      setReadError(err instanceof Error ? err.message : "The file could not be read.");
    } finally {
      setProgress(null);
    }
  };

  const loadSample = () => {
    const t = typeChoice !== "AUTO" && isChecked(typeChoice) ? typeChoice : "GSTIN_CERTIFICATE";
    reset();
    setAlert(null);
    setTypeChoice(t);
    setText(makeSampleText(t, org, sampleVariant));
    setFileName(`SAMPLE_${t}_${sampleVariant}.txt`);
    setTextSource("synthetic_demo");
    setShowText(true);
  };

  const save = () => {
    const docType: DocumentType | null = analysis?.docType ?? (typeChoice !== "AUTO" ? typeChoice : null);
    if (!docType) return;
    const name = fileName || `${docType}_typed`;
    const result = addDocument(docType, name, text, {
      fileSize,
      textSource,
      analysis: analysis && analysis.docType ? analysis : undefined,
      ocrConfidence: readInfo?.ocrConfidence
    });
    if (result.success) {
      const st = result.document.ocrExtractedData?.docStatus;
      const ok = st === "valid" || st === "expiring" || (!st && result.document.verificationStatus === "VERIFIED");
      const changed = result.recheckChanges ?? [];
      setAlert({
        ok: ok && !changed.some(c => !usableStatus(c.to)),
        message: (st && st !== "valid"
          ? `Saved ${typeLabel(docType)} with problems. It will not count towards scheme readiness until fixed.`
          : `Saved ${typeLabel(docType)}. The checks show the number is well-formed and consistent, not that it was issued.`) +
          (changed.length ? ` Re-checked your other documents against it: ${describeChanges(changed)}.` : "")
      });
      reset();
    } else {
      setAlert({ ok: false, message: `Not saved: ${result.error}` });
    }
  };

  const recheckAll = () => {
    const changed = recheckOrgDocuments();
    setAlert({
      ok: !changed.some(c => !usableStatus(c.to)),
      message: changed.length
        ? `Re-checked ${orgDocs.length} documents against each other and your profile: ${describeChanges(changed)}.`
        : `Re-checked ${orgDocs.length} documents against each other and your profile. No status changed.`
    });
  };

  const busy = !!progress;
  const canSave = hasOrg && !busy && !!text.trim() && (
    (analysis && analysis.status !== "unreadable") || (otherTypeCheck?.isValid ?? false)
  );

  return (
    <div className="page space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--rule)] pb-6">
        <div>
          <div className="eyebrow mb-1">Documents</div>
          <h1 className="page-title">Your documents</h1>
          <p className="page-lede mt-2">
            Upload a registration certificate as a PDF or photo. GrantPulse reads it in your browser (the file is never
            uploaded), checks the number&apos;s structure and checksum, and cross-checks it against your profile and your other
            documents. It cannot confirm a number with the issuing authority.
          </p>
        </div>
        <div className="p-3 bg-[var(--paper-deep)] border border-[var(--rule)] rounded text-xs flex items-center gap-3">
          <Building2 className="w-4 h-4 text-[var(--stamp)]" />
          <div>
            <div className="text-[11px] text-[var(--ink-soft)]">Checking against:</div>
            <div className="font-bold text-[var(--ink)] truncate max-w-[220px]">{currentOrg.name}</div>
            {hasOrg && <div className="text-[11px] text-[var(--ink-soft)]">{currentOrg.entityType} · {currentOrg.state}</div>}
          </div>
        </div>
      </div>

      {alert && (
        <div className={cn(
          "p-4 border text-xs rounded flex items-center justify-between gap-3",
          alert.ok ? "bg-[var(--verified-bg)] border-[var(--verified)] text-[var(--verified)]" : "bg-[var(--stamp-bg)] border-[var(--stamp)] text-[var(--stamp)]"
        )}>
          <div className="flex items-center gap-2 font-semibold">
            {alert.ok ? <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> : <XCircle className="w-4 h-4 flex-shrink-0" />}
            <span>{alert.message}</span>
          </div>
          <button type="button" onClick={() => setAlert(null)} aria-label="Dismiss"><X className="w-4 h-4" /></button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT: add and check a document */}
        <div className="lg:col-span-5 bg-[var(--paper-deep)] border border-[var(--rule)] rounded p-6 space-y-5">
          <h2 className="text-xs font-bold text-[var(--ink)] flex items-center gap-2 border-b border-[var(--rule)] pb-3">
            <Upload className="w-4 h-4 text-[var(--stamp)]" /> Add a document
          </h2>

          {!hasOrg ? (
            <p className="text-xs text-[var(--ink-soft)]">
              Add your organisation first: documents are checked against its name, type and state.{" "}
              <Link href="/onboarding" className="text-[var(--stamp)] font-bold">Add organisation</Link>
            </p>
          ) : (
            <div className="space-y-4 text-xs">
              <div>
                <label htmlFor="doc-type" className="block font-semibold text-[var(--ink)] mb-1">Document type</label>
                <select
                  id="doc-type"
                  value={typeChoice}
                  onChange={e => setTypeChoice(e.target.value as "AUTO" | DocumentType)}
                  className="w-full bg-[var(--paper)] border border-[var(--rule)] px-3 py-2 text-[var(--ink)] rounded"
                >
                  <option value="AUTO">Detect automatically</option>
                  <optgroup label="Fully checked">
                    {CHECKED_TYPES.map(t => <option key={t} value={t}>{DOC_TYPE_LABELS[t]}</option>)}
                  </optgroup>
                  <optgroup label="Number format only">
                    {Object.entries(OTHER_TYPES).map(([t, l]) => <option key={t} value={t}>{l}</option>)}
                  </optgroup>
                </select>
              </div>

              <label className={cn(
                "border-2 border-dashed border-[var(--rule)] hover:border-[var(--stamp)] bg-[var(--paper)] rounded p-5 flex flex-col items-center gap-2 cursor-pointer transition-colors",
                busy && "pointer-events-none opacity-60"
              )}>
                <Upload className="w-6 h-6 text-[var(--ink-soft)]" />
                <div className="text-center">
                  <span className="font-bold text-[var(--ink)]">Choose a PDF or photo</span>
                  <div className="text-[11px] text-[var(--ink-soft)] mt-0.5">PDF, PNG, JPG or WEBP, up to 10 MB · {fileName || "no file chosen"}</div>
                </div>
                <input type="file" accept={ACCEPTED_FILE_TYPES} className="hidden" onChange={e => { handleFile(e.target.files?.[0]); e.target.value = ""; }} />
              </label>

              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--ink-soft)]">
                <Sparkles className="w-3 h-3 text-[var(--stamp)]" />
                <span>No certificate to hand? Load a synthetic sample:</span>
                <select
                  value={sampleVariant}
                  onChange={e => setSampleVariant(e.target.value as SampleVariant)}
                  className="bg-[var(--paper)] border border-[var(--rule)] px-1.5 py-0.5 rounded"
                  aria-label="Sample variant"
                >
                  {(Object.keys(SAMPLE_VARIANT_LABELS) as SampleVariant[]).map(v => <option key={v} value={v}>{SAMPLE_VARIANT_LABELS[v]}</option>)}
                </select>
                <button type="button" onClick={loadSample} className="font-bold text-[var(--stamp)] hover:underline">Load</button>
              </div>

              {progress && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-[var(--ink)]">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-[var(--stamp)]" /> {progress.message}
                  </div>
                  {progress.fraction !== undefined && (
                    <div className="h-1.5 bg-[var(--paper)] rounded-full overflow-hidden border border-[var(--rule)]/40">
                      <div className="h-full bg-[var(--stamp)] transition-all" style={{ width: `${Math.round(progress.fraction * 100)}%` }} />
                    </div>
                  )}
                </div>
              )}
              {readError && <p className="text-[var(--stamp)]">{readError}</p>}

              {(text || readInfo) && !busy && (
                <div className="space-y-3 p-4 bg-[var(--paper)] border border-[var(--rule)] rounded">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-[var(--ink)] text-sm">
                      {analysis?.docType ? DOC_TYPE_LABELS[analysis.docType] : typeChoice !== "AUTO" ? typeLabel(typeChoice) : "Unknown type"}
                    </div>
                    {analysis && <StatusPill status={analysis.status} />}
                    {otherTypeCheck && (
                      <span className={cn("px-2 py-0.5 rounded text-[11px] font-bold border", otherTypeCheck.isValid ? STATUS_STYLE.valid.cls : STATUS_STYLE.mismatch.cls)}>
                        {otherTypeCheck.isValid ? "Format found" : "Format not found"}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[var(--ink-soft)]">
                    {TEXT_SOURCE_LABEL[textSource]}
                    {readInfo?.ocrConfidence !== undefined && ` · OCR confidence ${readInfo.ocrConfidence}%`}
                    {textSource === "synthetic_demo" && " · invented data, will be labelled Synthetic demo"}
                  </div>

                  {analysis && (
                    <>
                      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                        <dt className="text-[var(--ink-soft)]">Number</dt>
                        <dd className="font-mono font-semibold text-[var(--ink)] break-all">{analysis.fields.id ?? "not found"}</dd>
                        <dt className="text-[var(--ink-soft)]">Name</dt>
                        <dd className="text-[var(--ink)]">{analysis.fields.name ?? "not found"}</dd>
                        {analysis.fields.validity && (<>
                          <dt className="text-[var(--ink-soft)]">Valid</dt>
                          <dd className="text-[var(--ink)]">AY {analysis.fields.validity.fromAy} to AY {analysis.fields.validity.toAy} (until {formatDate(analysis.fields.validity.expiresOn)})</dd>
                        </>)}
                      </dl>
                      <CheckList checks={analysis.checks} />
                    </>
                  )}
                  {otherTypeCheck && !otherTypeCheck.isValid && (
                    <p className="text-[var(--ink-soft)]">{otherTypeCheck.errors.join(" ")}</p>
                  )}

                  <button type="button" onClick={() => setShowText(s => !s)} className="flex items-center gap-1 text-[11px] font-bold text-[var(--ink-soft)] hover:text-[var(--ink)]">
                    <ChevronDown className={cn("w-3.5 h-3.5 transition-transform", showText && "rotate-180")} />
                    {showText ? "Hide" : "Show and correct"} the text that was read
                  </button>
                  {showText && (
                    <textarea
                      value={text}
                      onChange={e => { setText(e.target.value); if (textSource !== "synthetic_demo") setTextSource("typed_by_user"); }}
                      rows={8}
                      aria-label="Text read from the document"
                      className="w-full bg-[var(--paper-deep)] border border-[var(--rule)] p-2 font-mono text-[11px] leading-relaxed rounded"
                    />
                  )}

                  <div className="flex gap-2 pt-1">
                    <button type="button" onClick={save} disabled={!canSave} className="flex-1 py-2 bg-[var(--ink)] hover:bg-[var(--ink-hover)] text-[var(--paper)] font-bold rounded flex items-center justify-center gap-2 disabled:opacity-50">
                      <ShieldCheck className="w-4 h-4" /> Save to my documents
                    </button>
                    <button type="button" onClick={reset} className="px-3 py-2 border border-[var(--rule)] rounded text-[var(--ink-soft)] hover:text-[var(--ink)]">Clear</button>
                  </div>
                </div>
              )}

              {!text && !readInfo && !busy && (
                <p className="text-[11px] text-[var(--ink-soft)]">
                  PDFs downloaded from a government portal are read instantly. Scans and photos go through OCR, which takes
                  a few seconds and downloads the OCR model once.{" "}
                  <button type="button" onClick={() => { setShowText(true); setText(" "); }} className="font-bold text-[var(--stamp)] hover:underline">Type the details instead</button>
                </p>
              )}
            </div>
          )}
        </div>

        {/* RIGHT: saved documents and readiness */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-[var(--paper-deep)] border border-[var(--rule)] rounded p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--rule)] pb-3">
              <div>
                <h3 className="font-serif font-bold text-lg text-[var(--ink)]">Saved documents ({orgDocs.length})</h3>
                <p className="text-xs text-[var(--ink-soft)]">Only documents whose checks passed count towards scheme readiness.</p>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <span className="pill pill-ok">{orgDocs.filter(d => d.verificationStatus === "VERIFIED").length} usable</span>
                {orgDocs.length > 0 && (
                  <button
                    type="button"
                    onClick={recheckAll}
                    className="btn btn-secondary btn-sm"
                    title="Re-run the offline checks on every saved document, against each other and your current profile. Also catches orders that expired since upload."
                  >
                    Re-check all
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-3">
              {orgDocs.map(doc => {
                const st = docStatusOf(doc);
                const problems = doc.ocrExtractedData?.checks?.filter(c => c.status !== "pass").length ?? 0;
                return (
                  <div key={doc.id} className="p-4 bg-[var(--paper)] border border-[var(--rule)] rounded flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {st ? <StatusPill status={st} /> : (
                          <span className={cn("px-2 py-0.5 rounded text-[11px] font-bold border", doc.verificationStatus === "VERIFIED" ? STATUS_STYLE.valid.cls : STATUS_STYLE.mismatch.cls)}>
                            {doc.verificationStatus === "VERIFIED" ? "Format found" : "Format not found"}
                          </span>
                        )}
                        {doc.textSource === "synthetic_demo" && <SourceBadge source="synthetic_demo" />}
                        <span className="text-xs text-[var(--ink-soft)] truncate">{doc.fileName}</span>
                      </div>
                      <h4 className="font-serif font-bold text-sm text-[var(--ink)]">{typeLabel(doc.docType)}</h4>
                      <div className="text-xs text-[var(--ink-soft)] flex flex-wrap items-center gap-3">
                        {doc.ocrExtractedData?.extractedId && (
                          <span className="font-mono font-semibold text-[var(--ink)] px-1.5 py-0.5 rounded border border-[var(--rule)]">{doc.ocrExtractedData.extractedId}</span>
                        )}
                        {doc.ocrExtractedData?.expiryDate && <span>Valid until {formatDate(doc.ocrExtractedData.expiryDate)}</span>}
                        {problems > 0 && <span className="text-[var(--stamp)] font-semibold">{problems} issue{problems > 1 ? "s" : ""}</span>}
                        <span>Added {formatDate(doc.uploadedAt)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 self-start sm:self-center">
                      <button type="button" onClick={() => setInspect(doc)} className="px-3 py-1.5 border border-[var(--rule)] hover:border-[var(--ink)] text-xs rounded flex items-center gap-1.5">
                        <Eye className="w-3.5 h-3.5 text-[var(--stamp)]" /> Details
                      </button>
                      <button type="button" onClick={() => deleteDocument(doc.id)} className="px-2.5 py-1.5 text-xs text-[var(--stamp)] hover:bg-[var(--stamp)]/10 rounded flex items-center gap-1" title="Delete document">
                        <Trash2 className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Delete</span>
                      </button>
                    </div>
                  </div>
                );
              })}
              {orgDocs.length === 0 && (
                <div className="p-8 border border-dashed border-[var(--rule)] text-center text-xs text-[var(--ink-soft)] rounded">
                  No documents saved for this organisation yet.
                </div>
              )}
            </div>
          </div>

          <div className="bg-[var(--paper-deep)] border border-[var(--rule)] rounded p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--rule)] pb-3">
              <div>
                <h3 className="font-serif font-bold text-lg text-[var(--ink)]">Document checklist by scheme</h3>
                <p className="text-xs text-[var(--ink-soft)]">Share of each scheme&apos;s mandatory documents you hold with all checks passed</p>
              </div>
              <Link href="/schemes" className="text-xs text-[var(--stamp)] hover:underline font-bold flex items-center gap-1">
                Schemes <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="space-y-3">
              {schemes.slice(0, 4).map(scheme => {
                const r = getOrgDocumentReadiness(scheme.id);
                return (
                  <div key={scheme.id} className="p-4 bg-[var(--paper)] border border-[var(--rule)] rounded space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <h4 className="font-serif font-bold text-sm text-[var(--ink)]">{scheme.title}</h4>
                      <div className="text-xs font-bold">
                        <span className={r.score >= 70 ? "text-[var(--verified)]" : "text-[var(--pending)]"}>{r.score}%</span>
                        <span className="text-[11px] text-[var(--ink-soft)] font-normal"> ({r.mandatoryVerified}/{r.mandatoryTotal} mandatory)</span>
                      </div>
                    </div>
                    <div className="w-full h-1.5 bg-[var(--paper-deep)] rounded-full overflow-hidden border border-[var(--rule)]/40">
                      <div className={cn("h-full", r.score >= 60 ? "bg-[var(--verified)]" : "bg-[var(--pending)]")} style={{ width: `${r.score}%` }} />
                    </div>
                    {r.missingMandatory.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-[var(--stamp)]">
                        <span className="font-semibold">Missing or failing:</span>
                        {r.missingMandatory.map(m => (
                          <span key={m.docType} className="px-1.5 bg-[var(--paper-deep)] border border-[var(--rule)] rounded text-[var(--ink)]">{m.name}</span>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-[var(--verified)] font-bold pt-1 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> All mandatory documents held and checked.
                      </div>
                    )}
                  </div>
                );
              })}
              {schemes.length === 0 && (
                <div className="p-8 border border-dashed border-[var(--rule)] text-center text-xs text-[var(--ink-soft)] rounded">No schemes in the catalog.</div>
              )}
            </div>
          </div>
        </div>
      </div>

      {inspect && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-[var(--paper)] border border-[var(--ink)] max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl rounded overflow-hidden text-xs">
            <div className="p-4 border-b border-[var(--rule)] flex items-center justify-between bg-[var(--paper-deep)]">
              <div>
                <h3 className="font-bold font-serif text-base text-[var(--ink)]">{typeLabel(inspect.docType)}</h3>
                <div className="font-mono text-[11px] text-[var(--ink-soft)]">{inspect.fileName}</div>
              </div>
              <button type="button" onClick={() => setInspect(null)} aria-label="Close" className="p-1 text-[var(--ink-soft)] hover:text-[var(--ink)]"><X className="w-4 h-4" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              <dl className="grid grid-cols-2 gap-4">
                <div><dt className="text-[var(--ink-soft)]">Number</dt><dd className="font-mono font-bold text-[var(--ink)]">{inspect.ocrExtractedData?.extractedId ?? "—"}</dd></div>
                <div><dt className="text-[var(--ink-soft)]">Name on document</dt><dd className="font-bold text-[var(--ink)]">{inspect.ocrExtractedData?.extractedName ?? "—"}</dd></div>
                <div><dt className="text-[var(--ink-soft)]">Text source</dt><dd className="font-bold text-[var(--ink)]">
                  {inspect.textSource ? TEXT_SOURCE_LABEL[inspect.textSource] : "Not recorded"}
                  {inspect.ocrExtractedData?.ocrConfidence !== undefined && ` (${inspect.ocrExtractedData.ocrConfidence}% confidence)`}
                </dd></div>
                <div><dt className="text-[var(--ink-soft)]">Checked on</dt><dd className="font-bold text-[var(--ink)]">{formatDate(inspect.uploadedAt)}</dd></div>
              </dl>

              {inspect.ocrExtractedData?.checks ? (
                <div className="space-y-2">
                  <div className="font-bold text-[var(--ink)]">Checks</div>
                  <CheckList checks={inspect.ocrExtractedData.checks} />
                </div>
              ) : (
                <div className="p-3 border border-[var(--rule)] rounded text-[var(--ink-soft)]">
                  Number format only: {INDIAN_REG_REGEXES[inspect.docType]?.description ?? "no rule for this type"}.
                </div>
              )}
              <p className="text-[var(--ink-soft)]">
                These checks show the number is well-formed and consistent. They do not confirm it with the issuing authority. The file itself is not stored.
              </p>
              <div className="space-y-1.5">
                <div className="font-bold text-[var(--ink)]">Text that was checked</div>
                <div className="p-3 border border-[var(--rule)] rounded font-mono text-[11px] max-h-40 overflow-y-auto whitespace-pre-wrap">
                  {inspect.ocrExtractedData?.rawTextSnippet || "No text stored."}
                </div>
              </div>
            </div>
            <div className="p-4 border-t border-[var(--rule)] bg-[var(--paper-deep)] flex items-center justify-between">
              <button type="button" onClick={() => { deleteDocument(inspect.id); setInspect(null); }} className="px-3 py-1.5 border border-[var(--stamp)]/40 text-[var(--stamp)] font-bold rounded flex items-center gap-1.5">
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
              <button type="button" onClick={() => setInspect(null)} className="btn-ink text-xs py-1.5 px-4">Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
