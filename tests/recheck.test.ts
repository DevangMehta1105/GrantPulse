// "Re-check all": saved documents are re-checked from their stored fields, against each other.
import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeDocument, type CheckedDocType, type DocAnalysis } from "../src/lib/docs/analyze.ts";
import { makeSampleText } from "../src/lib/docs/samples.ts";
import { recheckDocuments } from "../src/lib/docs/recheck.ts";
import type { UserDocument } from "../src/lib/types.ts";

const ORG = { name: "Asha Vidya Trust", entityType: "Trust", state: "Maharashtra" };
const TODAY = new Date("2026-11-22T00:00:00Z");

/** A saved document as the app stores it after upload (same fields as addAnalyzedDocument). */
function saved(docType: CheckedDocType, a: DocAnalysis, idOverride?: string): UserDocument {
  const usable = a.status === "valid" || a.status === "expiring";
  return {
    id: docType, orgId: "o1", docType, fileName: `${docType}.pdf`, fileSize: 1, fileUrl: "", uploadedAt: "2026-11-01T00:00:00Z",
    verificationStatus: usable ? "VERIFIED" : "FAILED",
    ocrExtractedData: { extractedId: idOverride ?? a.fields.id, extractedName: a.fields.name, validity: a.fields.validity, confidenceScore: usable ? 100 : 0, checks: a.checks, docStatus: a.status }
  };
}

test("re-check: a PAN uploaded after the GST certificate is now cross-checked against it", () => {
  // The GST certificate was saved first, with no PAN to compare: it passed.
  const gst = saved("GSTIN_CERTIFICATE", analyzeDocument(makeSampleText("GSTIN_CERTIFICATE", ORG, "valid", TODAY), ORG, {}, undefined, TODAY));
  assert.equal(gst.ocrExtractedData?.docStatus, "valid");
  // Then a PAN that differs from the one inside the GSTIN (same holder type and initial, other digits).
  const realPan = gst.ocrExtractedData!.extractedId!.slice(2, 12);
  const otherPan = realPan.slice(0, 5) + (realPan.slice(5, 9) === "9999" ? "1111" : "9999") + realPan[9];
  const pan = saved("PAN_CARD", analyzeDocument(makeSampleText("PAN_CARD", ORG, "valid", TODAY), ORG, {}, undefined, TODAY), otherPan);

  const { documents, changes } = recheckDocuments([gst, pan], ORG, TODAY);
  const g = documents.find(d => d.docType === "GSTIN_CERTIFICATE")!;
  assert.equal(g.ocrExtractedData?.docStatus, "mismatch");
  assert.equal(g.verificationStatus, "FAILED");
  assert.ok(g.validationErrors?.some(e => e.includes("Same PAN as the PAN card")), g.validationErrors?.join(" | "));
  assert.ok(changes.some(c => c.docId === "GSTIN_CERTIFICATE" && c.from === "valid" && c.to === "mismatch"));
});

test("re-check: an order that was valid at upload is expired once its date has passed", () => {
  const a = analyzeDocument(makeSampleText("80G_REGISTRATION", ORG, "valid", TODAY), ORG, {}, undefined, TODAY);
  const doc = saved("80G_REGISTRATION", a);
  assert.ok(doc.ocrExtractedData?.docStatus === "valid" || doc.ocrExtractedData?.docStatus === "expiring");
  const later = new Date(new Date(a.fields.validity!.expiresOn).getTime() + 86_400_000);
  const { documents, changes } = recheckDocuments([doc], ORG, later);
  assert.equal(documents[0].ocrExtractedData?.docStatus, "expired");
  assert.equal(changes[0].to, "expired");
});

test("re-check: consistent documents stay as they are; unchecked types are left alone", () => {
  const pan = saved("PAN_CARD", analyzeDocument(makeSampleText("PAN_CARD", ORG, "valid", TODAY), ORG, {}, undefined, TODAY));
  const gst = saved("GSTIN_CERTIFICATE", analyzeDocument(makeSampleText("GSTIN_CERTIFICATE", ORG, "valid", TODAY), ORG, {}, undefined, TODAY));
  const fcra: UserDocument = { ...pan, id: "fcra", docType: "FCRA_CERTIFICATE", ocrExtractedData: { confidenceScore: 100 } };
  const { documents, changes } = recheckDocuments([pan, gst, fcra], ORG, TODAY);
  assert.deepEqual(changes, []);
  assert.ok(documents.slice(0, 2).every(d => d.verificationStatus === "VERIFIED"));
  assert.equal(documents[2], fcra);
});
