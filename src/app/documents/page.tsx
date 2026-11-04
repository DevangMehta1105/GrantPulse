"use client";

import React, { useState } from "react";
import { useApp } from "@/context/AppContext";
import { DocumentType, UserDocument } from "@/lib/types";
import { INDIAN_REG_REGEXES } from "@/lib/ocr/validator";
import { processDocumentOcr } from "@/lib/ocr/extractor";
import { formatDate, documentStatusLabel } from "@/lib/utils";
import { SourceBadge } from "@/components/provenance/SourceBadge";
import { 
  FileCheck2, 
  Upload, 
  Search, 
  ShieldCheck, 
  AlertTriangle, 
  XCircle, 
  FileText, 
  Hash, 
  Eye, 
  CheckCircle2, 
  X, 
  Sparkles,
  Layers,
  ArrowRight,
  FileCode2,
  RefreshCw,
  Building2,
  Calendar,
  Lock,
  Trash2
} from "lucide-react";
import { cn } from "@/lib/utils";
import Link from "next/link";

// SYNTHETIC samples with fictional organisations and numbers, for demos only.
// Anything saved from a sample is labelled "Synthetic demo" in the vault.
const CERTIFICATE_PRESETS: Record<DocumentType, { fileName: string; sampleText: string; desc: string }> = {
  GSTIN_CERTIFICATE: {
    fileName: "GST_REG06_Certificate.pdf",
    sampleText: "GOVERNMENT OF INDIA. FORM GST REG-06. REGISTRATION CERTIFICATE. Registration Number: 29AABCV9821K1Z3. Legal Name: VIDYUT MICRO MOBILITY PRIVATE LIMITED. Trade Name: Vidyut Mobility. Principal Place of Business: Bangalore, Karnataka 560001. Date of issue: 01/09/2022. State Tax Officer.",
    desc: "Principal Place of Business REG-06 with 15-char GSTIN"
  },
  PAN_CARD: {
    fileName: "Company_PAN_Card.jpg",
    sampleText: "INCOME TAX DEPARTMENT GOVT OF INDIA. Permanent Account Number: AAACG0567K. Name: VIDYUT MICRO MOBILITY PVT LTD. Father's/Incorporation Date: 19/08/2022. Signature of Authorized Signatory.",
    desc: "10-character corporate Permanent Account Number"
  },
  UDYAM_CERTIFICATE: {
    fileName: "Udyam_MSME_Registration.pdf",
    sampleText: "MINISTRY OF MICRO, SMALL & MEDIUM ENTERPRISES. UDYAM REGISTRATION CERTIFICATE. Udyam Registration Number: UDYAM-KR-03-0048192. Name of Enterprise: VIDYUT MICRO MOBILITY PRIVATE LIMITED. Major Activity: Manufacturing & CleanTech. Enterprise Type: Micro. Date of Commencement: 01/09/2022.",
    desc: "Official MoMSME Udyam Tier Certificate"
  },
  '12A_REGISTRATION': {
    fileName: "Form_10AC_Section_12A.pdf",
    sampleText: "INCOME TAX DEPARTMENT. FORM NO. 10AC. ORDER FOR REGISTRATION UNDER SECTION 12A/12AB OF THE INCOME TAX ACT, 1961. Unique Registration Number (URN): AABTA4921KE20214. Name: AROGYA RURAL HEALTHCARE TRUST. Section: 12A(1)(ac)(i). Date of Order: 10/05/2021. Assessment Year: 2021-22 to 2026-27.",
    desc: "Form 10AC Section 12A/12AB URN Order"
  },
  '80G_REGISTRATION': {
    fileName: "Form_10AC_Section_80G.pdf",
    sampleText: "INCOME TAX DEPARTMENT. FORM NO. 10AC. ORDER FOR APPROVAL UNDER SECTION 80G(5)(vi) OF THE INCOME TAX ACT, 1961. Unique Registration Number (URN): AABTA4921KG20218. Name: AROGYA RURAL HEALTHCARE TRUST. Date of Order: 10/05/2021. Valid from AY 2021-22 onwards. Commissioner of Income Tax (Exemptions).",
    desc: "Form 10AC Section 80G Donor Tax Exemption"
  },
  NGO_DARPAN_CERTIFICATE: {
    fileName: "NITI_Aayog_NGO_Darpan.pdf",
    sampleText: "NITI AAYOG - GOVERNMENT OF INDIA. NGO-DARPAN PORTAL ACKNOWLEDGMENT. Unique Identification Number: DL/2024/0398471. Legal Entity: AROGYA RURAL HEALTHCARE TRUST. Registration No: 4921/2019. Registered Address: New Delhi, India. Key Sector: Health & Family Welfare.",
    desc: "NITI Aayog Portal Registration ID"
  },
  CSR1_CERTIFICATE: {
    fileName: "MCA_Form_CSR1_Approval.pdf",
    sampleText: "MINISTRY OF CORPORATE AFFAIRS - GOVERNMENT OF INDIA. OFFICE OF THE REGISTRAR OF COMPANIES. REGISTRATION OF ENTITIES FOR UNDERTAKING CSR ACTIVITIES (FORM CSR-1). Registration Number: CSR00049281. This is to certify that GREENROOTS AGRO FOUNDATION has been registered under MCA Rule 4(2). Date: 14/04/2021.",
    desc: "MCA Form CSR-1 Philanthropic Grant License"
  },
  FCRA_CERTIFICATE: {
    fileName: "MHA_FCRA_Registration.pdf",
    sampleText: "MINISTRY OF HOME AFFAIRS - FOREIGNERS DIVISION (FCRA). CERTIFICATE OF REGISTRATION UNDER SECTION 11(1) OF THE FOREIGN CONTRIBUTION (REGULATION) ACT, 2010. FCRA Registration Number: 031420987. Entity: AROGYA RURAL HEALTHCARE TRUST. Nature: Social / Educational. Valid for foreign grant acceptance.",
    desc: "Ministry of Home Affairs FCRA License"
  },
  AUDITED_FINANCIALS: {
    fileName: "CA_Audited_Balance_Sheet_FY24.pdf",
    sampleText: "INDEPENDENT AUDITOR'S REPORT. To the Members of VIDYUT MICRO MOBILITY PRIVATE LIMITED. We have audited the Balance Sheet and Statement of Profit and Loss for FY 2023-24. In our opinion, the financial statements give a true and fair view. Chartered Accountants LLP, CA Membership No: 049821, UDIN: 24049821AAAAA1234.",
    desc: "CA Audited Financials with UDIN Verification"
  },
  PROJECT_PROPOSAL: {
    fileName: "Grant_Technical_Proposal_v1.pdf",
    sampleText: "DETAILED TECHNICAL & FINANCIAL PROJECT PROPOSAL. Project Title: Scalable Solar Micro-Mobility for Tier-2 Agrarian Logistics. Applicant: VIDYUT MICRO MOBILITY PVT LTD. Executive Summary: Hardware prototype deployment with 3-phase milestone budget breakdown and SROI impact KPIs as per GFR 12-A guidelines.",
    desc: "Technical Project Proposal Dossier"
  }
};


type TextSource = NonNullable<UserDocument["textSource"]>;

const TEXT_SOURCE_LABEL: Record<TextSource, string> = {
  extracted_from_text_file: "Read from text file",
  typed_by_user: "Typed by user",
  synthetic_demo: "Synthetic sample"
};

const isTextFile = (file: File) =>
  file.type.startsWith("text") || /\.(txt|json|csv)$/i.test(file.name);

export default function DocumentsPage() {
  const { documents, currentOrg, addDocument, deleteDocument, schemes, getOrgDocumentReadiness } = useApp();
  const [selectedDocType, setSelectedDocType] = useState<DocumentType>("GSTIN_CERTIFICATE");
  const [fileNameInput, setFileNameInput] = useState("");
  const [fileSize, setFileSize] = useState(0);
  const [ocrTextInput, setOcrTextInput] = useState("");
  const [textSource, setTextSource] = useState<TextSource>("typed_by_user");
  const [fileNotice, setFileNotice] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [selectedDocForInspect, setSelectedDocForInspect] = useState<UserDocument | null>(null);
  const [uploadSuccessAlert, setUploadSuccessAlert] = useState<string | null>(null);
  const [uploadErrorAlert, setUploadErrorAlert] = useState<string | null>(null);

  const orgDocs = documents.filter(d => d.orgId === currentOrg.id);

  const handleDocTypeChange = (type: DocumentType) => {
    setSelectedDocType(type);
    // Do not pre-fill sample text: the user must supply the certificate's real text.
  };

  const loadSyntheticSample = () => {
    const preset = CERTIFICATE_PRESETS[selectedDocType];
    setOcrTextInput(preset.sampleText);
    setFileNameInput(`SAMPLE_${preset.fileName}`);
    setFileSize(0);
    setTextSource("synthetic_demo");
    setFileNotice("Loaded a synthetic sample with a fictional organisation. It will be saved as a Synthetic demo document.");
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileNameInput(file.name);
    setFileSize(file.size);
    setUploadErrorAlert(null);

    if (!isTextFile(file)) {
      // No OCR: we cannot read scanned PDFs or images. Say so instead of inventing text.
      setOcrTextInput("");
      setTextSource("typed_by_user");
      setFileNotice(
        "GrantPulse cannot read text from PDFs or images (there is no OCR). Type the registration number and name exactly as printed on the certificate below."
      );
      return;
    }

    setIsScanning(true);
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = (event.target?.result as string) || "";
      setOcrTextInput(content.slice(0, 5000));
      setTextSource("extracted_from_text_file");
      setFileNotice(content.trim() ? "Text read from the file. Check it before saving." : "The file contained no text.");
      setIsScanning(false);
    };
    reader.onerror = () => {
      setFileNotice("The file could not be read.");
      setIsScanning(false);
    };
    reader.readAsText(file);
  };

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setUploadSuccessAlert(null);
    setUploadErrorAlert(null);

    const name = fileNameInput || `${selectedDocType}_typed_details`;
    const nameCheck = processDocumentOcr(selectedDocType, name, ocrTextInput, currentOrg.name, fileSize);
    const result = addDocument(selectedDocType, name, ocrTextInput, { fileSize, textSource });
    const label = selectedDocType.replace(/_/g, " ");

    if (result.success) {
      const warnings = nameCheck.errors.filter(err => err.startsWith("Warning"));
      setUploadSuccessAlert(
        `Format check passed for ${label}${result.document.ocrExtractedData?.extractedId ? ` (${result.document.ocrExtractedData.extractedId})` : ""}. ` +
        `This only confirms the number's format, not that it is genuine or active.` +
        (warnings.length ? ` ${warnings.join(" ")}` : "")
      );
      setOcrTextInput("");
      setFileNameInput("");
      setFileSize(0);
      setTextSource("typed_by_user");
      setFileNotice(null);
    } else {
      setUploadErrorAlert(`Not saved: ${result.error || "the expected number format was not found."}`);
    }
  };

  return (
    <div className="page space-y-8">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--rule)] pb-6">
        <div>
          <div className="eyebrow mb-1">
            Documents
          </div>
          <h1 className="page-title">
            Your documents
          </h1>
          <p className="page-lede mt-2">
            Record your registration certificates once. GrantPulse checks that each registration number has the right format (GSTIN, PAN, Udyam, 12A/80G, CSR-1, FCRA) and shows which scheme documents are still missing. It does not confirm numbers with the issuing authority, cannot read scanned PDFs or images, and does not store the file itself yet.
          </p>
        </div>

        <div className="p-3 bg-[var(--paper-deep)] border border-[var(--rule)] rounded text-xs flex items-center gap-3">
          <Building2 className="w-4 h-4 text-[var(--stamp)]" />
          <div>
            <div className="text-[11px] text-[var(--ink-soft)] ">Active Applicant Profile:</div>
            <div className="font-bold text-[var(--ink)] truncate max-w-[220px]">{currentOrg.name}</div>
          </div>
        </div>
      </div>

      {/* Upload Notification Alerts */}
      {uploadSuccessAlert && (
        <div className="p-4 bg-[var(--verified-bg)] border border-[var(--verified)] text-[var(--verified)] text-xs rounded flex items-center justify-between shadow-sm animate-fade-in">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-[var(--verified)]" />
            <span>{uploadSuccessAlert}</span>
          </div>
          <button onClick={() => setUploadSuccessAlert(null)} className="text-[var(--verified)] hover:opacity-75">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {uploadErrorAlert && (
        <div className="p-4 bg-red-100 border border-red-300 text-red-800 text-xs rounded flex items-center justify-between shadow-sm animate-fade-in">
          <div className="flex items-center gap-2 font-semibold">
            <XCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
            <span>{uploadErrorAlert}</span>
          </div>
          <button onClick={() => setUploadErrorAlert(null)} className="text-red-700 hover:opacity-75">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Grid: Upload Scanner (Left) & Document Vault Matrix (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* LEFT: Add a certificate */}
        <div className="lg:col-span-5 bg-[var(--paper-deep)] border border-[var(--rule)] rounded p-6 space-y-5 shadow-xs">
          <div className="border-b border-[var(--rule)] pb-3 flex items-center justify-between ">
            <h2 className="text-xs font-bold text-[var(--ink)] flex items-center gap-2">
              <Upload className="w-4 h-4 text-[var(--stamp)]" />
              <span>Add a certificate</span>
            </h2>
            <span className="text-[11px] text-[var(--ink-soft)] font-bold">Format check only · no OCR</span>
          </div>

          <form onSubmit={handleUploadSubmit} className="space-y-4 text-xs">
            {/* Document Type Dropdown */}
            <div>
              <label className="block font-semibold text-[var(--ink)] mb-1 text-xs">
                Certificate type
              </label>
              <select
                value={selectedDocType}
                onChange={(e) => handleDocTypeChange(e.target.value as DocumentType)}
                className="w-full bg-[var(--paper)] border border-[var(--rule)] px-3 py-2 text-[var(--ink)] text-xs rounded focus:outline-none focus:ring-1 focus:ring-[var(--stamp)] cursor-pointer"
              >
                {Object.keys(CERTIFICATE_PRESETS).map(type => (
                  <option key={type} value={type}>
                    {type.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-[var(--ink-soft)] mt-1">
                {CERTIFICATE_PRESETS[selectedDocType]?.desc}
              </p>
            </div>

            {/* Drag and Drop Zone */}
            <div>
              <label className="block font-semibold text-[var(--ink)] mb-1 text-xs">
                File (optional — text is read only from .txt, .json or .csv)
              </label>
              <label className="border-2 border-dashed border-[var(--rule)] hover:border-[var(--stamp)] bg-[var(--paper)] rounded p-5 flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors group">
                <Upload className="w-6 h-6 text-[var(--ink-soft)] group-hover:text-[var(--stamp)] transition-colors" />
                <div className="text-center text-xs">
                  <span className="font-bold text-[var(--ink)]">Click to browse</span> or drag &amp; drop certificate
                  <div className="text-[11px] text-[var(--ink-soft)] mt-0.5">Selected: {fileNameInput || "none"}</div>
                </div>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.txt,.json,.csv"
                  className="hidden"
                  onChange={handleFileUpload}
                />
              </label>
            </div>

            {/* Scanned OCR Text Stream */}
            <div>
              <div className="flex items-center justify-between mb-1 text-xs">
                <label className="font-semibold text-[var(--ink)]">
                  Certificate text to check · {TEXT_SOURCE_LABEL[textSource].toLowerCase()}
                </label>
                <button
                  type="button"
                  onClick={loadSyntheticSample}
                  className="text-[11px] text-[var(--ink-soft)] hover:text-[var(--stamp)] hover:underline flex items-center gap-1 font-medium transition-colors"
                  title="Fill in a fictional sample certificate for demos. Saved documents are labelled Synthetic demo."
                >
                  <Sparkles className="w-3 h-3 text-[var(--stamp)]" />
                  <span>Load synthetic sample</span>
                </button>
              </div>

              <textarea
                value={ocrTextInput}
                onChange={(e) => {
                  setOcrTextInput(e.target.value);
                  if (textSource !== "synthetic_demo") setTextSource("typed_by_user");
                }}
                placeholder="Type or paste the certificate details, e.g. the registration number and the organisation name as printed."
                rows={5}
                className="w-full bg-[var(--paper)] border border-[var(--rule)] p-3 text-[var(--ink)] text-xs leading-relaxed rounded focus:outline-none focus:ring-1 focus:ring-[var(--stamp)] shadow-inner"
                required
              />
              {fileNotice && (
                <p className="text-[11px] text-[var(--pending)] mt-1 leading-relaxed">{fileNotice}</p>
              )}
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isScanning || !ocrTextInput.trim()}
              className="w-full py-2.5 bg-[var(--ink)] hover:bg-[var(--ink-hover)] text-[var(--paper)] text-xs font-bold rounded flex items-center justify-center gap-2 transition-colors disabled:opacity-50 shadow-sm"
            >
              {isScanning ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin text-[var(--stamp)]" />
                  <span>Reading file...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4 text-[var(--stamp)]" />
                  <span>Check format &amp; save</span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* RIGHT: Active Documents Vault & Scheme Readiness Matrix */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* Section: Uploaded Verified Documents */}
          <div className="bg-[var(--paper-deep)] border border-[var(--rule)] rounded p-6 space-y-4 shadow-xs">
            <div className="flex items-center justify-between border-b border-[var(--rule)] pb-3">
              <div>
                <h3 className="font-serif font-bold text-lg text-[var(--ink)]">
                  Saved Certificates ({orgDocs.length})
                </h3>
                <p className="text-xs text-[var(--ink-soft)] ">
                  Certificates for {currentOrg.name} whose number format was found. Not confirmed with the issuing authority.
                </p>
              </div>
              <span className="pill pill-ok flex-shrink-0">
                {orgDocs.filter(d => d.verificationStatus === "VERIFIED").length} Format OK
              </span>
            </div>

            <div className="space-y-3">
              {orgDocs.map((doc) => {
                const isVerified = doc.verificationStatus === "VERIFIED";

                return (
                  <div
                    key={doc.id}
                    className="p-4 bg-[var(--paper)] border border-[var(--rule)] hover:border-[var(--ink)] rounded flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors shadow-2xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className={cn(
                          "px-2 py-0.5 rounded text-[11px] font-bold ",
                          isVerified 
                            ? "bg-[var(--verified-bg)] text-[var(--verified)] border border-[var(--verified)]/30" 
                            : "bg-[var(--pending-bg)] text-[var(--pending)] border border-[var(--pending)]/30"
                        )}>
                          {documentStatusLabel(doc.verificationStatus)}
                        </span>
                        {doc.textSource === "synthetic_demo" && <SourceBadge source="synthetic_demo" />}
                        <span className="text-xs text-[var(--ink-soft)]">{doc.fileName}</span>
                      </div>

                      <h4 className="font-serif font-bold text-sm text-[var(--ink)]">
                        {doc.docType.replace(/_/g, ' ')}
                      </h4>

                      <div className="text-xs text-[var(--ink-soft)] flex items-center gap-3">
                        {doc.ocrExtractedData?.extractedId && (
                          <span className="font-mono font-semibold text-[var(--ink)] bg-[var(--paper)] px-1.5 py-0.5 rounded border border-[var(--rule)]">
                            {doc.ocrExtractedData.extractedId}
                          </span>
                        )}
                        <span>Added: {formatDate(doc.uploadedAt)}</span>
                        {doc.textSource && <span>{TEXT_SOURCE_LABEL[doc.textSource]}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-start sm:self-center">
                      <button
                        type="button"
                        onClick={() => setSelectedDocForInspect(doc)}
                        className="px-3 py-1.5 bg-[var(--paper-deep)] hover:bg-[var(--paper)] text-[var(--ink)] border border-[var(--rule)] hover:border-[var(--ink)] text-xs rounded flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5 text-[var(--stamp)]" />
                        <span>Details</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => deleteDocument(doc.id)}
                        className="px-2.5 py-1.5 text-xs text-[var(--stamp)] hover:bg-[var(--stamp)]/10 border border-transparent hover:border-[var(--stamp)]/30 rounded flex items-center gap-1 cursor-pointer transition-colors"
                        title="Delete certificate from vault"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Delete</span>
                      </button>
                    </div>
                  </div>
                );
              })}

              {orgDocs.length === 0 && (
                <div className="p-8 border border-dashed border-[var(--rule)] text-center text-xs text-[var(--ink-soft)] rounded">
                  No documents saved for this organisation yet. Add a certificate on the left.
                </div>
              )}
            </div>
          </div>

          {/* Section: Scheme Document Readiness Matrix */}
          <div className="bg-[var(--paper-deep)] border border-[var(--rule)] rounded p-6 space-y-4 shadow-xs">
            <div className="flex items-center justify-between border-b border-[var(--rule)] pb-3">
              <div>
                <h3 className="font-serif font-bold text-lg text-[var(--ink)]">
                  Document Checklist by Scheme
                </h3>
                <p className="text-xs text-[var(--ink-soft)] ">
                  Share of each scheme&apos;s mandatory documents that you have saved with a valid number format
                </p>
              </div>
              <Link
                href="/schemes"
                className="text-xs text-[var(--stamp)] hover:underline font-bold flex items-center gap-1"
              >
                <span>Grant Catalog</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="space-y-3">
              {schemes.slice(0, 4).map((scheme) => {
                const readiness = getOrgDocumentReadiness(scheme.id);
                const isReady = readiness.score >= 70;

                return (
                  <div key={scheme.id} className="p-4 bg-[var(--paper)] border border-[var(--rule)] rounded space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <h4 className="font-serif font-bold text-sm text-[var(--ink)]">
                        {scheme.title}
                      </h4>
                      <div className="text-xs font-bold flex items-center gap-2">
                        <span className={isReady ? "text-[var(--verified)]" : "text-[var(--pending)]"}>
                          {readiness.score}% of mandatory docs
                        </span>
                        <span className="text-[11px] text-[var(--ink-soft)] font-normal">
                          ({readiness.mandatoryVerified}/{readiness.mandatoryTotal} docs)
                        </span>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full h-1.5 bg-[var(--paper-deep)] rounded-full overflow-hidden border border-[var(--rule)]/40">
                      <div
                        className={cn(
                          "h-full transition-all duration-500",
                          readiness.score === 100 ? "bg-[var(--verified)]" :
                          readiness.score >= 60 ? "bg-[var(--verified)]" : "bg-[var(--pending)]"
                        )}
                        style={{ width: `${readiness.score}%` }}
                      />
                    </div>

                    {/* Missing requirements tag */}
                    {readiness.missingMandatory.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-[var(--stamp)]">
                        <span className="font-semibold">Missing:</span>
                        {readiness.missingMandatory.map(m => (
                          <span key={m.docType} className="px-1.5 py-0.2 bg-[var(--paper-deep)] border border-[var(--rule)] rounded text-[var(--ink)]">
                            {m.name}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-[var(--verified)] font-bold pt-1 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>All mandatory documents saved (format checked). Review originals before applying.</span>
                      </div>
                    )}
                  </div>
                );
              })}

              {schemes.length === 0 && (
                <div className="p-8 border border-dashed border-[var(--rule)] text-center text-xs text-[var(--ink-soft)] rounded">
                  No schemes in the catalog.
                </div>
              )}
            </div>
          </div>

        </div>
      </div>

      {/* Lifecycle Flow Action Banner */}
      <div className="p-5 bg-[var(--paper)] border border-[var(--ink)]/20 rounded-xl flex flex-col md:flex-row items-center justify-between gap-4 ">
        <div className="space-y-1 text-center md:text-left">
          <div className="text-[11px] text-[var(--stamp)] font-bold flex items-center justify-center md:justify-start gap-1.5">
            <span>Next Stage of Grant Application</span>
            <span>&rarr;</span>
          </div>
          <div className="font-serif font-bold text-base text-[var(--ink)]">
            Ready to find matching government &amp; CSR grants?
          </div>
          <p className="text-xs text-[var(--ink-soft)]">
            Your organisation profile is checked against each scheme&apos;s eligibility rules, with the reasoning shown.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/schemes"
            className="px-5 py-2.5 bg-[var(--ink)] hover:bg-[var(--ink-hover)] text-[var(--paper)] text-xs font-bold rounded-lg transition-all shadow-sm flex items-center gap-2"
          >
            <span>Advance to Step 2: Grant Discovery &amp; Match</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* INSPECT DOSSIER MODAL */}
      {selectedDocForInspect && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--paper)] border border-[var(--ink)] max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl rounded overflow-hidden text-xs">
            {/* Modal Header */}
            <div className="p-4 border-b border-[var(--rule)] flex items-center justify-between bg-[var(--paper-deep)]">
              <div className="flex items-center gap-2.5">
                <span className="seal">GP</span>
                <div>
                  <h3 className="font-bold serif text-base text-[var(--ink)]">
                    Document details
                  </h3>
                  <div className="font-mono text-[11px] text-[var(--ink-soft)]">{selectedDocForInspect.id} · {selectedDocForInspect.fileName}</div>
                </div>
              </div>
              <button 
                onClick={() => setSelectedDocForInspect(null)} 
                className="text-[var(--ink-soft)] hover:text-[var(--ink)] cursor-pointer p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Certificate Summary Card */}
              <div className="p-4 bg-[var(--paper-deep)] border border-[var(--rule)] rounded space-y-3 ">
                <div className="flex items-center justify-between border-b border-[var(--rule)]/60 pb-2">
                  <span className="text-xs text-[var(--ink-soft)] ">Document Type:</span>
                  <span className="font-bold text-[var(--ink)] text-sm">{selectedDocForInspect.docType.replace(/_/g, ' ')}</span>
                </div>

                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-[var(--ink-soft)]">Number found in text:</span>
                    <div className="font-bold text-[var(--stamp)] text-xs mt-0.5">
                      {selectedDocForInspect.ocrExtractedData?.extractedId || "N/A"}
                    </div>
                  </div>

                  <div>
                    <span className="text-[var(--ink-soft)]">Format check:</span>
                    <div className="font-bold text-[var(--ink)] text-xs mt-0.5">
                      {documentStatusLabel(selectedDocForInspect.verificationStatus)}
                    </div>
                  </div>

                  <div>
                    <span className="text-[var(--ink-soft)]">Text source:</span>
                    <div className="font-bold text-[var(--ink)] text-xs mt-0.5 truncate">
                      {selectedDocForInspect.textSource ? TEXT_SOURCE_LABEL[selectedDocForInspect.textSource] : "Not recorded"}
                    </div>
                  </div>

                  <div>
                    <span className="text-[var(--ink-soft)]">Checked on:</span>
                    <div className="font-bold text-[var(--ink)] text-xs mt-0.5">
                      {formatDate(selectedDocForInspect.uploadedAt)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Regulatory Pattern Details */}
              <div className="p-4 bg-white/40 border border-[var(--rule)] rounded space-y-2 text-xs">
                <div className="font-bold text-[var(--ink)] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[var(--verified)]" />
                  <span>Format rule that was checked</span>
                </div>
                <div className="text-[var(--ink-soft)]">
                  {INDIAN_REG_REGEXES[selectedDocForInspect.docType]?.description || "No format rule for this document type"}
                </div>
                <div className="text-[var(--ink-soft)] pt-1">
                  A matching format does not prove the number is genuine or currently active. The original file is not stored by GrantPulse.
                </div>
              </div>

              {/* Raw OCR Text Snippet */}
              <div className="space-y-1.5 ">
                <div className="text-xs font-bold text-[var(--ink)] ">Text that was checked:</div>
                <div className="p-3 bg-[var(--paper)] border border-[var(--rule)] rounded-lg font-mono text-xs text-[var(--ink)] leading-relaxed max-h-40 overflow-y-auto whitespace-pre-wrap">
                  {selectedDocForInspect.ocrExtractedData?.rawTextSnippet || "No text stored."}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-[var(--rule)] bg-[var(--paper-deep)] flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  deleteDocument(selectedDocForInspect.id);
                  setSelectedDocForInspect(null);
                }}
                className="px-3 py-1.5 bg-red-100 hover:bg-red-200 text-red-800 border border-red-300 text-xs font-bold rounded flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5 text-red-600" />
                <span>Delete from Vault</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedDocForInspect(null)}
                className="btn-ink text-xs py-1.5 px-4"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
