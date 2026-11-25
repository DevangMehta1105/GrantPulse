// Module A -> rule engine: uploaded documents as evidence, and the combined readiness score.
import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateSchemeEligibility } from "../src/lib/ast-engine/evaluator.ts";
import { buildFlagEvidence } from "../src/lib/ast-engine/evidence.ts";
import { combineReadiness } from "../src/lib/ast-engine/readiness.ts";
import type { AstGroupNode, Organization, RequiredDocumentDef, UserDocument } from "../src/lib/types.ts";

const TODAY = new Date("2026-11-25T00:00:00Z");

const org = (flags: Partial<Organization["complianceFlags"]> = {}): Organization => ({
  id: "o1", name: "Asha Trust", entityType: "Trust", turnoverInr: 0, incorporationDate: "2018-01-01", yearsOfOperation: 8,
  udyamTier: "None", state: "Maharashtra", sector: "Education",
  complianceFlags: { hasGstin: false, hasPan: true, hasUdyam: false, has12A: true, has80G: true, hasNgoDarpan: false, hasFcra: false, hasCsr1: false, ...flags } as Organization["complianceFlags"],
  missionDescription: "", contactEmail: "", created_at: ""
});

const doc = (docType: UserDocument["docType"], status: "VERIFIED" | "FAILED", extra: Partial<NonNullable<UserDocument["ocrExtractedData"]>> = {}, errors: string[] = []): UserDocument => ({
  id: docType, orgId: "o1", docType, fileName: `${docType}.pdf`, fileSize: 1, fileUrl: "", uploadedAt: "2026-11-01T00:00:00Z",
  verificationStatus: status, ocrExtractedData: { confidenceScore: 100, ...extra }, validationErrors: errors
});

const AST: AstGroupNode = { operator: "AND", children: [
  { field: "entityType", operator: "IN", value: ["Trust", "Society"], description: "Trust or society" },
  { field: "complianceFlags.has12A", operator: "EQUALS", value: true, description: "Holds 12A" },
  { field: "complianceFlags.has80G", operator: "EQUALS", value: true, description: "Holds 80G" },
  { field: "complianceFlags.hasCsr1", operator: "EQUALS", value: true, description: "Holds CSR-1" }
] };

const ruleFor = (r: ReturnType<typeof evaluateSchemeEligibility>, d: string) => r.trace.children!.find(c => c.description === d)!;

test("evidence: no documents -> the profile decides, marked self-declared", () => {
  const r = evaluateSchemeEligibility(AST, org(), buildFlagEvidence([], TODAY));
  assert.equal(ruleFor(r, "Holds 12A").passed, true);
  assert.equal(ruleFor(r, "Holds 12A").evidence?.kind, "self_declared");
  assert.equal(ruleFor(r, "Holds CSR-1").passed, false);
  assert.equal(ruleFor(r, "Trust or society").evidence, undefined); // not a document-backed rule
});

test("evidence: a checked document backs the rule, even when the profile flag is off", () => {
  const ev = buildFlagEvidence([doc("CSR1_CERTIFICATE", "VERIFIED", { docStatus: "valid" })], TODAY);
  const r = evaluateSchemeEligibility(AST, org(), ev);
  assert.equal(ruleFor(r, "Holds CSR-1").passed, true);
  assert.equal(ruleFor(r, "Holds CSR-1").evidence?.kind, "document");
  assert.match(ruleFor(r, "Holds CSR-1").reason, /Backed by your CSR-1 registration/);
});

test("evidence: an expired order fails the rule, whatever the profile says", () => {
  const byStatus = doc("80G_REGISTRATION", "FAILED", { docStatus: "expired", validity: { fromAy: "2021-22", toAy: "2025-26", expiresOn: "2025-03-31" } });
  const r = evaluateSchemeEligibility(AST, org(), buildFlagEvidence([byStatus], TODAY));
  assert.equal(ruleFor(r, "Holds 80G").passed, false);
  assert.match(ruleFor(r, "Holds 80G").reason, /expired on 2025-03-31/);
  // Verified when uploaded, but the expiry date has passed since.
  const lapsed = doc("12A_REGISTRATION", "VERIFIED", { docStatus: "expiring", validity: { fromAy: "2022-23", toAy: "2026-27", expiresOn: "2026-11-01" } });
  assert.equal(buildFlagEvidence([lapsed], TODAY)["complianceFlags.has12A"].kind, "expired");
});

test("evidence: a document that failed its checks falls back to the profile, with the problem stated", () => {
  const bad = doc("12A_REGISTRATION", "FAILED", { docStatus: "mismatch" }, ["The PAN inside the URN does not match your PAN."]);
  const r = evaluateSchemeEligibility(AST, org(), buildFlagEvidence([bad], TODAY));
  const t = ruleFor(r, "Holds 12A");
  assert.equal(t.passed, true);
  assert.equal(t.evidence?.kind, "document_problem");
  assert.match(t.reason, /does not match your PAN/);
});

test("combined readiness: rules and mandatory documents count one each", () => {
  const required: RequiredDocumentDef[] = [
    { docType: "REG_12A", name: "12A certificate", isMandatory: true, description: "" },
    { docType: "REG_80G", name: "80G certificate", isMandatory: true, description: "" },
    { docType: "AUDITED", name: "Audited accounts", isMandatory: false, description: "" }
  ];
  const ev = buildFlagEvidence([doc("12A_REGISTRATION", "VERIFIED", { docStatus: "valid" })], TODAY);
  const r = evaluateSchemeEligibility(AST, org(), ev);
  const rd = combineReadiness(r, required, { missingMandatory: [required[1]] });
  // Rules: trust ok, 12A ok (document), 80G ok (self-declared), CSR-1 fails. Docs: 12A ok, 80G missing.
  assert.equal(rd.total, 6);
  assert.equal(rd.met, 4);
  assert.equal(rd.score, 67);
  assert.equal(rd.ready, false);
  assert.equal(rd.selfDeclaredPasses, 1);
  assert.ok(rd.items.every(i => i.reason.length > 0));
});
