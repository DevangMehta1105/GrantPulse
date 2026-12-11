// Run with: npm test   (uses Node's built-in test runner; no extra packages)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  gstinCheckChar, validateGstin, validatePan, checkPanMatchesProfile, validateCin, validateUdyam,
  validateUrn, validateCsr1, parseAyValidity, checkExpiry, jaroWinkler, checkNameMatch, normalizeOrgName
} from "../src/lib/docs/checks.ts";
import { classifyDocument, repairByShape, analyzeDocument, findName } from "../src/lib/docs/analyze.ts";

const statusOf = (checks: { id: string; status: string }[], id: string) => checks.find(c => c.id === id)?.status;
const ORG = { name: "Asha Vidya Trust", entityType: "Trust", state: "Maharashtra" };
const TODAY = new Date("2026-11-22T12:00:00");

test("GSTIN check character matches the example published in GST documentation", () => {
  assert.equal(gstinCheckChar("27AAPFU0939F1Z"), "V");
});

test("validateGstin passes a correct GSTIN and fails one wrong character", () => {
  const ok = validateGstin("27AAPFU0939F1ZV");
  assert.ok(ok.every(c => c.status === "pass"), JSON.stringify(ok));
  assert.equal(statusOf(validateGstin("27AAPFU0939F1ZW"), "gstin.checksum"), "fail");
  assert.equal(statusOf(validateGstin("27AAPFU0939F1Z"), "gstin.format"), "fail");
  assert.equal(statusOf(validateGstin("88AAPFU0939F1Z" + gstinCheckChar("88AAPFU0939F1Z")), "gstin.state"), "fail");
});

test("PAN format and holder type", () => {
  assert.ok(validatePan("AAATA1234K").every(c => c.status === "pass"));
  assert.equal(statusOf(validatePan("AAAXA1234K"), "pan.holder"), "fail");
  assert.equal(statusOf(validatePan("AAA1234K"), "pan.format"), "fail");
});

test("PAN must fit the organisation type and name", () => {
  assert.equal(statusOf(checkPanMatchesProfile("AAATA1234K", "Trust", "Asha Vidya Trust"), "pan.entity"), "pass");
  assert.equal(statusOf(checkPanMatchesProfile("AAACA1234K", "Trust", "Asha Vidya Trust"), "pan.entity"), "fail");
  assert.equal(statusOf(checkPanMatchesProfile("AAATB1234K", "Trust", "Asha Vidya Trust"), "pan.initial"), "warn");
  assert.equal(statusOf(checkPanMatchesProfile("AAATA1234K", "Trust", "The Asha Vidya Trust"), "pan.initial"), "pass");
});

test("CIN structure", () => {
  const ok = validateCin("U85300MH2015NPL123456", "Section 8", 2026);
  assert.ok(ok.every(c => c.status === "pass"), JSON.stringify(ok));
  assert.equal(statusOf(validateCin("U85300MH2015PTC123456", "Section 8", 2026), "cin.entity"), "fail");
  assert.equal(statusOf(validateCin("U85300MH2035PTC123456", undefined, 2026), "cin.year"), "fail");
  assert.equal(statusOf(validateCin("U85300ZZ2015PTC123456", undefined, 2026), "cin.state"), "fail");
});

test("Udyam, CSR-1 and URN formats", () => {
  assert.ok(validateUdyam("UDYAM-MH-01-0089241").every(c => c.status === "pass"));
  assert.equal(statusOf(validateUdyam("UDYAM-MH-1-0089241"), "udyam.format"), "fail");
  assert.equal(statusOf(validateCsr1("CSR00049281"), "csr1.format"), "pass");
  assert.equal(statusOf(validateCsr1("CSR0049281"), "csr1.format"), "fail");
  assert.ok(validateUrn("AAATA1234KE20214", "urn", "URN").every(c => c.status === "pass"));
  assert.equal(statusOf(validateUrn("AAATA1234KE2021", "urn", "URN"), "urn.format"), "fail");
});

test("assessment-year validity and expiry", () => {
  const v = parseAyValidity("This registration is valid from A.Y. 2022-23 to A.Y. 2026-27.");
  assert.deepEqual(v, { fromAy: "2022-23", toAy: "2026-27", expiresOn: "2026-03-31" });
  assert.equal(checkExpiry("2026-03-31", TODAY).status, "fail");
  assert.equal(checkExpiry("2027-03-31", TODAY).status, "warn");
  assert.equal(checkExpiry("2029-03-31", TODAY).status, "pass");
});

test("name matching ignores legal suffixes and tolerates small OCR errors", () => {
  assert.equal(normalizeOrgName("Greenleaf Agro Pvt. Ltd."), "greenleaf agro");
  assert.ok(jaroWinkler("asha vidya trust", "asha vidya trust") === 1);
  assert.equal(checkNameMatch("ASHA VIDYA TRUST", "Asha Vidya Trust").status, "pass");
  assert.equal(checkNameMatch("Asha Vidva Trust", "Asha Vidya Trust").status, "pass");
  assert.equal(checkNameMatch("Sunrise Foods", "Asha Vidya Trust").status, "fail");
});

test("OCR repair fixes letter/digit swaps in the right positions", () => {
  assert.equal(repairByShape("AAATA1234K", "LLLLLDDDDL"), "AAATA1234K");
  assert.equal(repairByShape("AAATAI2O4K", "LLLLLDDDDL"), "AAATA1204K");
  assert.equal(repairByShape("2TAAPFU0939F1ZV", "DDLLLLLDDDDLXXX"), "2TAAPFU0939F1ZV"); // ambiguous: left alone
});

test("classifyDocument recognises each type", () => {
  assert.equal(classifyDocument("Government of India\nForm GST REG-06\nRegistration Certificate"), "GSTIN_CERTIFICATE");
  assert.equal(classifyDocument("INCOME TAX DEPARTMENT\nPermanent Account Number"), "PAN_CARD");
  assert.equal(classifyDocument("UDYAM REGISTRATION CERTIFICATE\nUDYAM-MH-01-0089241"), "UDYAM_CERTIFICATE");
  assert.equal(classifyDocument("FORM NO. 10AC\nOrder for registration under section 12AB"), "12A_REGISTRATION");
  assert.equal(classifyDocument("FORM NO. 10AC\nOrder for approval under section 80G\n80G approval"), "80G_REGISTRATION");
  assert.equal(classifyDocument("Acknowledgement of Form CSR-1\nCSR00049281"), "CSR1_CERTIFICATE");
  assert.equal(classifyDocument("Grocery bill"), null);
});

test("findName reads the value after a name label", () => {
  assert.equal(findName("1. Legal Name : Asha Vidya Trust\n2. Trade Name: -"), "Asha Vidya Trust");
  assert.equal(findName("Name of the Trust/Institution\nAsha Vidya Trust\nPAN AAATA1234K"), "Asha Vidya Trust");
  assert.equal(findName("Nam.\n KUSHAGRA MANEESH GANDHI\nfm Fathers Name"), "KUSHAGRA MANEESH GANDHI");
});

test("end to end: consistent 12AB order is valid; tampered PAN is a mismatch", () => {
  const text = `FORM NO. 10AC
Order for registration under section 12AB
Name of the Trust/Institution: Asha Vidya Trust
PAN: AAATA1234K
Unique Registration Number (URN): AAATA1234KE20234
Validity: A.Y. 2027-28 to A.Y. 2031-32`;
  const good = analyzeDocument(text, ORG, { pan: "AAATA1234K" }, undefined, TODAY);
  assert.equal(good.docType, "12A_REGISTRATION");
  assert.equal(good.status, "valid", JSON.stringify(good.checks, null, 1));

  const bad = analyzeDocument(text, ORG, { pan: "AAATB9999K" }, undefined, TODAY);
  assert.equal(bad.status, "mismatch");
  assert.equal(statusOf(bad.checks, "cross.pan"), "fail");
});

test("end to end: expired 80G order", () => {
  const text = `FORM NO. 10AC\nApproval under section 80G (80G)\nName of the Trust: Asha Vidya Trust\nURN: AAATA1234KF20214\nValid from AY 2022-23 to AY 2026-27`;
  assert.equal(analyzeDocument(text, ORG, {}, undefined, TODAY).status, "expired");
});

test("end to end: unreadable when no number is found", () => {
  const r = analyzeDocument("INCOME TAX DEPARTMENT\nPermanent Account Number\n(blurred)", ORG, {}, undefined, TODAY);
  assert.equal(r.docType, "PAN_CARD");
  assert.equal(r.status, "unreadable");
});

import { makeSampleText, type SampleVariant } from "../src/lib/docs/samples.ts";
import type { CheckedDocType } from "../src/lib/docs/analyze.ts";

test("synthetic samples: correct ones pass, broken ones are caught", () => {
  const orgs = [
    { name: "Asha Vidya Trust", entityType: "Trust", state: "Maharashtra" },
    { name: "Greenleaf Agro Pvt Ltd", entityType: "Private Limited", state: "Karnataka" }
  ];
  const types: CheckedDocType[] = ["PAN_CARD", "GSTIN_CERTIFICATE", "UDYAM_CERTIFICATE", "CSR1_CERTIFICATE", "12A_REGISTRATION", "80G_REGISTRATION"];
  const expect: Record<SampleVariant, string[]> = {
    valid: ["valid"], bad_checksum: ["mismatch"], wrong_pan: ["mismatch"], wrong_name: ["mismatch"], expired: ["expired"]
  };
  for (const org of orgs) {
    const panText = makeSampleText("PAN_CARD", org, "valid", TODAY);
    const pan = analyzeDocument(panText, org, {}, undefined, TODAY).fields.id!;
    for (const t of types) {
      for (const v of Object.keys(expect) as SampleVariant[]) {
        if (v === "expired" && !t.startsWith("12A") && !t.startsWith("80G")) continue;
        if (v === "wrong_pan" && (t === "PAN_CARD" || t === "CSR1_CERTIFICATE" || t === "UDYAM_CERTIFICATE")) continue;
        const text = makeSampleText(t, org, v, TODAY);
        const r = analyzeDocument(text, org, { pan }, undefined, TODAY);
        assert.equal(r.docType, t, `${org.name} ${t} ${v}: classified as ${r.docType}`);
        assert.ok(expect[v].includes(r.status), `${org.name} ${t} ${v}: got ${r.status}\n${JSON.stringify(r.checks.filter(c => c.status !== "pass"), null, 1)}`);
      }
    }
  }
});

test("GSTIN 14th character: OCR's 2 or 7 is repaired to Z", () => {
  assert.equal(repairByShape("27AAPFU0939F12V", "DDLLLLLDDDDLXZX"), "27AAPFU0939F1ZV");
  assert.equal(repairByShape("27AAPFU0939F17V", "DDLLLLLDDDDLXZX"), "27AAPFU0939F1ZV");
});

test("12A order with an unreadable validity period is not verified", () => {
  const text = `FORM NO. 10AC\nOrder for registration under section 12AB\nName of the Trust/Institution: Asha Vidya Trust\nURN: AAATA1234KE20234\nValidity: (smudged)`;
  assert.equal(analyzeDocument(text, ORG, {}, undefined, TODAY).status, "unreadable");
});
