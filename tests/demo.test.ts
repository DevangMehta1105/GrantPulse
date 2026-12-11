// The viva demo data must keep telling its two stories.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDemoData, isDemoId } from "../src/lib/demo.ts";
import { buildFlagEvidence } from "../src/lib/ast-engine/evidence.ts";
import { evaluateSchemeEligibility } from "../src/lib/ast-engine/evaluator.ts";
import type { AstGroupNode } from "../src/lib/types.ts";

const TODAY = new Date("2026-11-25T00:00:00Z");
const { orgs, docs } = buildDemoData(TODAY);
const status = (orgId: string, type: string) => docs.find(d => d.orgId === orgId && d.docType === type)?.ocrExtractedData?.docStatus;

test("demo: every record is marked as demo and synthetic", () => {
  assert.equal(orgs.length, 3);
  assert.ok(orgs.every(o => isDemoId(o.id)) && docs.every(d => isDemoId(d.id) && isDemoId(d.orgId)));
  assert.ok(docs.every(d => d.textSource === "synthetic_demo"));
});

test("demo: Asha Vidya Trust's expired 80G order fails the CSR 80G rule", () => {
  const id = "demo-asha-vidya-trust";
  assert.equal(status(id, "PAN_CARD"), "valid");
  assert.equal(status(id, "12A_REGISTRATION"), "valid");
  assert.equal(status(id, "80G_REGISTRATION"), "expired");
  assert.equal(status(id, "CSR1_CERTIFICATE"), "valid");
  const csr: AstGroupNode = { operator: "AND", children: [
    { field: "entityType", operator: "IN", value: ["Trust", "Society", "Section 8"], description: "Trust, society or Section 8" },
    { field: "complianceFlags.has12A", operator: "EQUALS", value: true, description: "12A" },
    { field: "complianceFlags.has80G", operator: "EQUALS", value: true, description: "80G" },
    { field: "complianceFlags.hasCsr1", operator: "EQUALS", value: true, description: "CSR-1" }
  ] };
  const org = orgs.find(o => o.id === id)!;
  assert.equal(org.complianceFlags.has80G, true); // the profile claims it...
  const r = evaluateSchemeEligibility(csr, org, buildFlagEvidence(docs.filter(d => d.orgId === id), TODAY));
  const rule = (d: string) => r.trace.children!.find(c => c.description === d)!;
  assert.equal(rule("80G").passed, false); // ...but the expired order fails the rule
  assert.equal(rule("12A").evidence?.kind, "document");
  assert.equal(rule("CSR-1").evidence?.kind, "document");
  assert.equal(r.isEligible, false);
});

test("demo: Sunrise's GST certificate is a mismatch, so the GST rule rests on the profile", () => {
  const id = "demo-sunrise-precision";
  assert.equal(status(id, "PAN_CARD"), "valid");
  assert.equal(status(id, "UDYAM_CERTIFICATE"), "valid");
  assert.equal(status(id, "GSTIN_CERTIFICATE"), "mismatch");
  const ev = buildFlagEvidence(docs.filter(d => d.orgId === id), TODAY);
  assert.equal(ev["complianceFlags.hasGstin"].kind, "document_problem");
  assert.equal(ev["complianceFlags.hasUdyam"].kind, "document");
});

test("demo: GreenTrace Carbon Foundation has 12A verified, 80G expired, and PAN + CSR-1 un-uploaded", () => {
  const id = "demo-greentrace-carbon";
  assert.equal(status(id, "PAN_CARD"), undefined);
  assert.equal(status(id, "12A_REGISTRATION"), "valid");
  assert.equal(status(id, "80G_REGISTRATION"), "expired");
  assert.equal(status(id, "CSR1_CERTIFICATE"), undefined);
  const ev = buildFlagEvidence(docs.filter(d => d.orgId === id), TODAY);
  assert.equal(ev["complianceFlags.has12A"].kind, "document");
  assert.equal(ev["complianceFlags.has80G"].kind, "expired");
  assert.equal(ev["complianceFlags.hasCsr1"].kind, "self_declared");
});
