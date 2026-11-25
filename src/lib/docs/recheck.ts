/**
 * Re-checks saved documents without the files: the checks run on the fields read at upload time
 * (number, name, validity period, CIN), so no OCR is needed again.
 *
 * Why: cross-checks compare a document with the others already saved. A PAN uploaded after the
 * GST certificate used to leave the GST certificate unchecked against it. Re-checking also catches
 * orders that expired since upload and changes to the profile (name, entity type, state).
 */
import type { UserDocument } from "../types.ts";
import { DOC_TYPE_LABELS, findCin, overallStatus, runChecks, type CheckedDocType, type DocStatus, type OrgContext } from "./analyze.ts";

export interface RecheckChange {
  docId: string;
  label: string;
  from: DocStatus | undefined;
  to: DocStatus;
}

const isChecked = (t: string): t is CheckedDocType => t in DOC_TYPE_LABELS;

/** Problems in the same wording as at upload: every check that did not pass. */
export function problemsOf(checks: { status: string; label: string; detail: string }[]): string[] {
  return checks.filter(c => c.status !== "pass").map(c => `${c.label}: ${c.detail}`);
}

/**
 * Re-runs the offline checks on one organisation's saved documents against each other and the
 * profile. Returns the updated list (same order) and the documents whose status changed.
 * Documents of types without full checks (FCRA, NGO Darpan, ...) are returned unchanged.
 */
export function recheckDocuments(docs: UserDocument[], org: OrgContext, today: Date = new Date()): { documents: UserDocument[]; changes: RecheckChange[] } {
  const idOf = (type: string) => docs.find(d => d.docType === type)?.ocrExtractedData?.extractedId;
  const changes: RecheckChange[] = [];

  const documents = docs.map(doc => {
    const data = doc.ocrExtractedData;
    if (!isChecked(doc.docType) || !data) return doc;
    const fields = {
      id: data.extractedId,
      name: data.extractedName,
      validity: data.validity,
      // Older documents did not store the CIN: read it again from the stored text.
      cin: data.cin ?? (data.rawTextSnippet ? findCin(data.rawTextSnippet) : undefined)
    };
    // Cross-check against the OTHER documents only.
    const others = {
      pan: doc.docType === "PAN_CARD" ? undefined : idOf("PAN_CARD"),
      gstin: doc.docType === "GSTIN_CERTIFICATE" ? undefined : idOf("GSTIN_CERTIFICATE")
    };
    const checks = runChecks(doc.docType, fields, org, others, today);
    const status = overallStatus(fields, checks);
    const usable = status === "valid" || status === "expiring";
    if (status !== data.docStatus) changes.push({ docId: doc.id, label: DOC_TYPE_LABELS[doc.docType], from: data.docStatus, to: status });
    return {
      ...doc,
      verificationStatus: usable ? "VERIFIED" : "FAILED",
      ocrExtractedData: { ...data, checks, docStatus: status, confidenceScore: usable ? 100 : 0, recheckedAt: today.toISOString() },
      validationErrors: problemsOf(checks),
      verifiedAt: usable ? (doc.verifiedAt ?? today.toISOString()) : undefined
    } satisfies UserDocument;
  });
  return { documents, changes };
}
