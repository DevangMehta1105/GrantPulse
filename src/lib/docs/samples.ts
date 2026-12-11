/**
 * SYNTHETIC sample documents for demos and testing. The numbers are invented but structurally
 * valid (correct checksum, PAN embedded where it should be), built for the current organisation
 * so the cross-checks have something to agree with. Every sample is marked "SAMPLE".
 *
 * `variant` produces deliberately broken copies, used to show (and later measure) detection.
 */
import { gstinCheckChar, GST_STATE_CODES, LETTER_STATE_CODES, sameState, EXPECTED_PAN_TYPES } from "./checks.ts";
import type { CheckedDocType, OrgContext } from "./analyze.ts";

export type SampleVariant = "valid" | "bad_checksum" | "wrong_pan" | "wrong_name" | "expired";

export const SAMPLE_VARIANT_LABELS: Record<SampleVariant, string> = {
  valid: "Correct",
  bad_checksum: "Mistyped number",
  wrong_pan: "Another organisation's PAN",
  wrong_name: "Different name",
  expired: "Expired"
};

function hash(s: string): number {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function samplePan(org: OrgContext): string {
  const h = hash(org.name);
  const type = (EXPECTED_PAN_TYPES[org.entityType] ?? ["C"])[0];
  const initial = type === "P" ? LETTERS[h % 26] : (org.name.replace(/^the\s+/i, "").match(/[A-Za-z]/)?.[0] ?? "X").toUpperCase();
  const digits = String(1000 + (h % 9000));
  return `AA${LETTERS[(h >>> 5) % 26]}${type}${initial}${digits}${LETTERS[(h >>> 9) % 26]}`;
}

function gstStateCode(state: string): string {
  return Object.entries(GST_STATE_CODES).find(([, name]) => sameState(name, state))?.[0] ?? "27";
}

function letterStateCode(state: string): string {
  return Object.entries(LETTER_STATE_CODES).find(([, name]) => sameState(name, state))?.[0] ?? "MH";
}

export function sampleGstin(org: OrgContext, pan = samplePan(org)): string {
  const first14 = `${gstStateCode(org.state)}${pan}1Z`;
  return first14 + gstinCheckChar(first14);
}

function corruptLast(id: string): string {
  const last = id[id.length - 1];
  const swap = /[0-9]/.test(last) ? String((Number(last) + 3) % 10) : (last === "A" ? "B" : "A");
  return id.slice(0, -1) + swap;
}

export function makeSampleText(docType: CheckedDocType, org: OrgContext, variant: SampleVariant = "valid", today = new Date()): string {
  const name = variant === "wrong_name" ? "Sunrise Agro Industries" : org.name;
  const realPan = samplePan(org);
  const pan = variant === "wrong_pan" ? samplePan({ ...org, name: "Other Organisation " + org.name }) : realPan;
  const h = hash(org.name);
  const year = today.getFullYear();
  const header = "SAMPLE DOCUMENT - SYNTHETIC DATA - NOT ISSUED BY ANY AUTHORITY";

  switch (docType) {
    case "PAN_CARD": {
      const p = variant === "bad_checksum" ? realPan.slice(0, 3) + "X" + realPan.slice(4) : pan;
      return `${header}\nINCOME TAX DEPARTMENT\nGOVT. OF INDIA\nPermanent Account Number\n${p}\nName\n${name.toUpperCase()}\nDate of Incorporation/Formation\n01/04/2016`;
    }
    case "GSTIN_CERTIFICATE": {
      let g = sampleGstin(org, pan);
      if (variant === "bad_checksum") g = corruptLast(g);
      return `${header}\nGovernment of India\nForm GST REG-06\n[See Rule 10(1)]\nRegistration Certificate\nRegistration Number: ${g}\n1. Legal Name: ${name}\n2. Trade Name, if any: -\n3. Constitution of Business: ${org.entityType}\n4. Address of Principal Place of Business: ${org.state}\n5. Date of Liability: 01/07/2017\n6. Type of Registration: Regular`;
    }
    case "UDYAM_CERTIFICATE": {
      const n = `UDYAM-${letterStateCode(org.state)}-${String(h % 90 + 10)}-${String(1000000 + (h % 8999999)).padStart(7, "0")}`;
      const u = variant === "bad_checksum" ? n.replace(/^UDYAM-[A-Z]{2}/, "UDYAM-ZZ") : n;
      return `${header}\nGovernment of India\nMinistry of Micro, Small and Medium Enterprises\nUDYAM REGISTRATION CERTIFICATE\nUdyam Registration Number: ${u}\nType of Enterprise: Micro\nName of Enterprise: ${name.toUpperCase()}\nPAN: ${pan}\nDate of Udyam Registration: 12/08/2021`;
    }
    case "CSR1_CERTIFICATE": {
      const c = `CSR${String(h % 100000000).padStart(8, "0")}`;
      return `${header}\nMinistry of Corporate Affairs\nAcknowledgement of Form CSR-1\nRegistration of entities for undertaking CSR activities\nCSR Registration Number: ${variant === "bad_checksum" ? c.slice(0, -1) : c}\nName of the entity: ${name}\nPAN: ${pan}`;
    }
    case "12A_REGISTRATION":
    case "80G_REGISTRATION": {
      const is80g = docType === "80G_REGISTRATION";
      const regYear = variant === "expired" ? year - 6 : year - 1;
      let urn = `${pan}${is80g ? "F" : "E"}${regYear}${(h % 9) + 1}`;
      if (variant === "bad_checksum") urn = urn.slice(0, 3) + "X" + urn.slice(4);
      const fromAy = regYear + 1;
      const toAy = fromAy + 4;
      const ay = (y: number) => `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
      return `${header}\nGovernment of India\nIncome Tax Department\nFORM NO. 10AC\nOrder for ${is80g ? "approval under section 80G(5)" : "registration under section 12AB"}\nName of the Trust/Institution: ${name}\nPAN: ${pan}\nUnique Registration Number (URN): ${urn}\nSection: ${is80g ? "80G" : "12AB"}\nThe ${is80g ? "approval" : "registration"} is valid from A.Y. ${ay(fromAy)} to A.Y. ${ay(toAy)}`;
    }
  }
}
