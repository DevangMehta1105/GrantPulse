/**
 * Connects module A (checked documents) to the rule engine.
 *
 * Registration rules such as "Must hold 80G approval" are otherwise checked against the
 * self-declared profile flag. When the organisation has uploaded the matching document, its
 * check result becomes the evidence for that rule:
 *   - checked document (status valid / expiring) -> the rule passes, backed by the document
 *   - expired document                            -> the rule fails, whatever the profile says
 *   - document that failed its checks             -> falls back to the profile, flagged as a problem
 *   - no document                                 -> falls back to the profile, marked self-declared
 * A checked document proves a number is well-formed and consistent, never that it was issued.
 * Type-only imports, so `node --test` can run it directly.
 */
import type { DocumentType, UserDocument } from "../types.ts";

export type EvidenceKind = "document" | "expired" | "document_problem" | "self_declared";

export interface FlagEvidence {
  kind: EvidenceKind;
  docType: DocumentType;
  label: string;
  note: string;
}

/** Which uploaded document backs which profile flag. */
export const FLAG_DOCUMENTS: Record<string, { docType: DocumentType; label: string }> = {
  "complianceFlags.hasPan": { docType: "PAN_CARD", label: "PAN card" },
  "complianceFlags.hasGstin": { docType: "GSTIN_CERTIFICATE", label: "GST registration certificate" },
  "complianceFlags.hasUdyam": { docType: "UDYAM_CERTIFICATE", label: "Udyam registration certificate" },
  "complianceFlags.has12A": { docType: "12A_REGISTRATION", label: "12A/12AB registration order" },
  "complianceFlags.has80G": { docType: "80G_REGISTRATION", label: "80G approval order" },
  "complianceFlags.hasCsr1": { docType: "CSR1_CERTIFICATE", label: "CSR-1 registration" },
  "complianceFlags.hasNgoDarpan": { docType: "NGO_DARPAN_CERTIFICATE", label: "NGO Darpan certificate" },
  "complianceFlags.hasFcra": { docType: "FCRA_CERTIFICATE", label: "FCRA certificate" }
};

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** Evidence for every document-backed flag, from the organisation's saved documents. */
export function buildFlagEvidence(docs: UserDocument[], today: Date = new Date()): Record<string, FlagEvidence> {
  const out: Record<string, FlagEvidence> = {};
  for (const [field, { docType, label }] of Object.entries(FLAG_DOCUMENTS)) {
    // Newest upload of that type wins (a new upload replaces the old one anyway).
    const doc = docs.filter(d => d.docType === docType).sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))[0];
    const base = { docType, label };
    if (!doc) {
      out[field] = { ...base, kind: "self_declared", note: `Self-declared in your profile; no ${label} uploaded.` };
      continue;
    }
    const data = doc.ocrExtractedData;
    const expiresOn = data?.validity?.expiresOn ?? data?.expiryDate;
    // Expired when the check said so, or when the expiry date has passed since the upload.
    if (data?.docStatus === "expired" || (expiresOn && expiresOn < isoDay(today))) {
      out[field] = { ...base, kind: "expired", note: `Your ${label} expired${expiresOn ? ` on ${expiresOn}` : ""}. Upload the renewed one.` };
    } else if (doc.verificationStatus === "VERIFIED") {
      out[field] = { ...base, kind: "document", note: `Backed by your ${label} (offline checks passed${expiresOn ? `; valid until ${expiresOn}` : ""}).` };
    } else {
      const why = doc.validationErrors?.[0] ?? "it failed its checks";
      out[field] = { ...base, kind: "document_problem", note: `Self-declared; your uploaded ${label} did not pass: ${why}` };
    }
  }
  return out;
}
