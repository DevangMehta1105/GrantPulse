/**
 * Turns the text of one document (from a PDF text layer or OCR) into a type, fields and checks.
 * Pure functions, no browser APIs, so they run in tests and in the browser alike.
 */
import {
  type CheckResult,
  LETTER_STATE_CODES, sameState,
  validateGstin, validatePan, validateUdyam, validateCsr1, validateUrn, validateCin,
  checkPanMatchesProfile, checkNameMatch, parseAyValidity, checkExpiry, parseGstin, urnPan
} from "./checks.ts";

export type CheckedDocType = "PAN_CARD" | "GSTIN_CERTIFICATE" | "UDYAM_CERTIFICATE" | "12A_REGISTRATION" | "80G_REGISTRATION" | "CSR1_CERTIFICATE";

export const DOC_TYPE_LABELS: Record<CheckedDocType, string> = {
  PAN_CARD: "PAN card",
  GSTIN_CERTIFICATE: "GST registration (REG-06)",
  UDYAM_CERTIFICATE: "Udyam registration",
  "12A_REGISTRATION": "12A / 12AB registration",
  "80G_REGISTRATION": "80G approval",
  CSR1_CERTIFICATE: "CSR-1 registration"
};

export type DocStatus = "valid" | "expiring" | "mismatch" | "expired" | "unreadable";

export interface ExtractedFields {
  id?: string;
  name?: string;
  cin?: string;
  validity?: { fromAy: string; toAy: string; expiresOn: string };
}

export interface DocAnalysis {
  docType: CheckedDocType | null;
  fields: ExtractedFields;
  checks: CheckResult[];
  status: DocStatus;
}

export interface OrgContext {
  name: string;
  entityType: string;
  state: string;
}

// ---------------------------------------------------------------------------
// Classification
// ---------------------------------------------------------------------------

const has = (t: string, re: RegExp) => re.test(t);

/** Guesses the document type from keywords. Returns null when nothing fits. */
export function classifyDocument(text: string): CheckedDocType | null {
  const t = text.toUpperCase();
  if (has(t, /UDYAM\s*REGISTRATION|UDYAM-[A-Z]{2}-/)) return "UDYAM_CERTIFICATE";
  if (has(t, /REG-?\s?06|GOODS AND SERVICES TAX|REGISTRATION CERTIFICATE[\s\S]{0,200}GSTIN/)) return "GSTIN_CERTIFICATE";
  if (has(t, /CSR-?\s?1\b|CSR\s?[0-9]{8}/)) return "CSR1_CERTIFICATE";
  const is10ac = has(t, /10\s?AC|UNIQUE REGISTRATION NUMBER|\bURN\b/);
  if (is10ac || has(t, /SECTION\s*(12A|12AB|80G)/)) {
    const g80 = (t.match(/80G/g) || []).length;
    const g12 = (t.match(/12AB?\b/g) || []).length;
    return g80 > g12 ? "80G_REGISTRATION" : "12A_REGISTRATION";
  }
  if (has(t, /PERMANENT ACCOUNT NUMBER|INCOME TAX DEPARTMENT/)) return "PAN_CARD";
  return null;
}

// ---------------------------------------------------------------------------
// Field extraction
// ---------------------------------------------------------------------------

/**
 * OCR often confuses O/0, I/1, S/5, B/8, Z/2. Given a candidate and a shape string
 * (D = digit, L = letter, X = either, any other character is a fixed literal), fix the obvious swaps.
 * A digit where a fixed letter belongs (e.g. the GSTIN's 14th character "Z" read as 2 or 7) becomes that letter.
 */
export function repairByShape(candidate: string, shape: string): string {
  const toDigit: Record<string, string> = { O: "0", D: "0", Q: "0", I: "1", L: "1", S: "5", B: "8", Z: "2", G: "6" };
  const toLetter: Record<string, string> = { "0": "O", "1": "I", "5": "S", "8": "B", "2": "Z", "6": "G" };
  return candidate.split("").map((ch, i) => {
    const want = shape[i];
    if (want === "D" && !/[0-9]/.test(ch)) return toDigit[ch] ?? ch;
    if (want === "L" && !/[A-Z]/.test(ch)) return toLetter[ch] ?? ch;
    if (want && !"DLX".includes(want) && /[0-9]/.test(ch)) return want;
    return ch;
  }).join("");
}

const SHAPES = {
  PAN: "LLLLLDDDDL",
  GSTIN: "DDLLLLLDDDDLXZX", // 14th character is "Z" by default on every GSTIN
  URN: "LLLLLDDDDLLDDDDD"
};

/** Upper-cases and removes spaces that OCR inserts inside long identifiers. */
function compact(text: string): string {
  return text.toUpperCase().replace(/[ \t]+/g, " ");
}

function findRepaired(text: string, roughRe: RegExp, shape: string, strictRe: RegExp): string | undefined {
  for (const m of compact(text).matchAll(roughRe)) {
    const fixed = repairByShape(m[0].replace(/\s/g, ""), shape);
    if (strictRe.test(fixed)) return fixed;
  }
  return undefined;
}

export function findGstin(text: string) {
  return findRepaired(text, /\b[0-9A-Z]{15}\b/g, SHAPES.GSTIN, /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]{3}$/);
}
export function findPan(text: string) {
  return findRepaired(text, /\b[0-9A-Z]{10}\b/g, SHAPES.PAN, /^[A-Z]{5}[0-9]{4}[A-Z]$/);
}
export function findUrn(text: string) {
  return findRepaired(text, /\b[0-9A-Z]{16}\b/g, SHAPES.URN, /^[A-Z]{5}[0-9]{4}[A-Z]{2}[0-9]{5}$/);
}
export function findUdyam(text: string) {
  const m = compact(text).match(/UDYAM\s*-\s*([A-Z]{2})\s*-\s*([0-9O]{2})\s*-\s*([0-9O]{7})/);
  return m ? `UDYAM-${m[1]}-${m[2].replace(/O/g, "0")}-${m[3].replace(/O/g, "0")}` : undefined;
}
export function findCsr1(text: string) {
  const m = compact(text).match(/CSR\s?([0-9O]{6,10})\b/);
  return m ? `CSR${m[1].replace(/O/g, "0")}` : undefined;
}
export function findCin(text: string) {
  const m = compact(text).match(/\b[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}\b/);
  return m ? m[0] : undefined;
}

const NAME_LABELS = [
  "legal name of business", "legal name", "name of enterprise", "name of the enterprise",
  "name of the trust/institution", "name of the trust", "name of the institution", "name of the entity",
  "name of the company", "name of entity", "trade name", "name", "nam"
];

/** Reads the value after a "Name ..." label on the same line, or on the next line if the label stands alone. */
export function findName(text: string): string | undefined {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  for (const label of NAME_LABELS) {
    const re = new RegExp(`^(?:\\d+\\.?\\s*)?${label.replace(/[/]/g, "\\/")}\\.?\\s*[:\\-]?\\s*(.*)$`, "i");
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(re);
      if (!m) continue;
      const value = (m[1] || lines[i + 1] || "").replace(/^[:\-\s]+/, "").trim();
      if (value.length >= 3 && !/^(of|and)\b/i.test(value)) return value;
    }
  }
  return undefined;
}

export function extractFields(docType: CheckedDocType, text: string): ExtractedFields {
  const fields: ExtractedFields = { name: findName(text), cin: findCin(text) };
  switch (docType) {
    case "PAN_CARD": fields.id = findPan(text); break;
    case "GSTIN_CERTIFICATE": fields.id = findGstin(text); break;
    case "UDYAM_CERTIFICATE": fields.id = findUdyam(text); break;
    case "CSR1_CERTIFICATE": fields.id = findCsr1(text); break;
    case "12A_REGISTRATION":
    case "80G_REGISTRATION":
      fields.id = findUrn(text);
      fields.validity = parseAyValidity(text) ?? undefined;
      break;
  }
  return fields;
}

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

/** Fields already read from the organisation's other documents, for cross-checks. */
export interface OtherDocs {
  pan?: string;
  gstin?: string;
}

export function runChecks(docType: CheckedDocType, fields: ExtractedFields, org: OrgContext, others: OtherDocs = {}, today = new Date()): CheckResult[] {
  const out: CheckResult[] = [];
  const id = fields.id;

  if (!id) {
    out.push({ id: "id.found", label: "Registration number", status: "fail", detail: `No ${DOC_TYPE_LABELS[docType]} number could be read. Try a clearer scan, or a PDF downloaded from the portal.` });
  } else {
    switch (docType) {
      case "PAN_CARD":
        out.push(...validatePan(id), ...checkPanMatchesProfile(id, org.entityType, org.name));
        if (others.gstin) {
          const g = parseGstin(others.gstin);
          if (g) out.push(g.pan === id
            ? { id: "cross.gstin", label: "Same PAN as the GST certificate", status: "pass", detail: `The GSTIN contains ${id}.` }
            : { id: "cross.gstin", label: "Same PAN as the GST certificate", status: "fail", detail: `The GSTIN contains ${g.pan}, not ${id}.` });
        }
        break;
      case "GSTIN_CERTIFICATE": {
        out.push(...validateGstin(id));
        const g = parseGstin(id);
        if (g) {
          out.push(...checkPanMatchesProfile(g.pan, org.entityType, org.name));
          if (others.pan) out.push(g.pan === others.pan
            ? { id: "cross.pan", label: "Same PAN as the PAN card", status: "pass", detail: `Characters 3–12 are ${g.pan}.` }
            : { id: "cross.pan", label: "Same PAN as the PAN card", status: "fail", detail: `Characters 3–12 are ${g.pan}, but the PAN card says ${others.pan}.` });
          if (g.stateName && org.state) out.push(sameState(g.stateName, org.state)
            ? { id: "cross.state", label: "State matches profile", status: "pass", detail: `Registered in ${g.stateName}.` }
            : { id: "cross.state", label: "State matches profile", status: "warn", detail: `Registered in ${g.stateName}, but the profile says ${org.state}. Fine if this is a branch registration.` });
        }
        break;
      }
      case "UDYAM_CERTIFICATE": {
        out.push(...validateUdyam(id));
        const st = LETTER_STATE_CODES[id.slice(6, 8)];
        if (st && org.state) out.push(sameState(st, org.state)
          ? { id: "cross.state", label: "State matches profile", status: "pass", detail: `Registered in ${st}.` }
          : { id: "cross.state", label: "State matches profile", status: "warn", detail: `Registered in ${st}, but the profile says ${org.state}.` });
        break;
      }
      case "CSR1_CERTIFICATE":
        out.push(...validateCsr1(id));
        break;
      case "12A_REGISTRATION":
      case "80G_REGISTRATION": {
        out.push(...validateUrn(id, "urn", "Registration number (URN)"));
        const p = urnPan(id);
        if (p) {
          out.push(...checkPanMatchesProfile(p, org.entityType, org.name));
          if (others.pan) out.push(p === others.pan
            ? { id: "cross.pan", label: "Same PAN as the PAN card", status: "pass", detail: `The URN starts with ${p}.` }
            : { id: "cross.pan", label: "Same PAN as the PAN card", status: "fail", detail: `The URN starts with ${p}, but the PAN card says ${others.pan}.` });
        }
        break;
      }
    }
  }

  if (fields.cin) out.push(...validateCin(fields.cin, org.entityType, today.getFullYear()));

  if (docType === "12A_REGISTRATION" || docType === "80G_REGISTRATION") {
    out.push(fields.validity
      ? checkExpiry(fields.validity.expiresOn, today)
      : { id: "validity", label: "Validity", status: "warn", detail: "No validity period (\"AY 20xx-xx to AY 20xx-xx\") was found, so the expiry date is unknown. It will not count as verified until the period can be read (you can type it into the text below)." });
  }

  // A PAN card for an individual carries the person's name, not the organisation's.
  const nameApplies = !(docType === "PAN_CARD" && org.entityType === "Proprietorship");
  if (nameApplies) out.push(checkNameMatch(fields.name, org.name));

  return out;
}

export function overallStatus(fields: ExtractedFields, checks: CheckResult[]): DocStatus {
  if (!fields.id) return "unreadable";
  const validity = checks.find(c => c.id === "validity");
  // A 12A/80G order whose validity period can't be read must not count as verified.
  if (validity?.status === "warn" && !fields.validity) return "unreadable";
  if (validity?.status === "fail") return "expired";
  if (checks.some(c => c.status === "fail")) return "mismatch";
  if (validity?.status === "warn" && fields.validity) return "expiring";
  return "valid";
}

export function analyzeDocument(text: string, org: OrgContext, others: OtherDocs = {}, forcedType?: CheckedDocType, today = new Date()): DocAnalysis {
  const docType = forcedType ?? classifyDocument(text);
  if (!docType) {
    return {
      docType: null,
      fields: {},
      checks: [{ id: "type", label: "Document type", status: "fail", detail: "This does not look like a PAN, GST, Udyam, 12A, 80G or CSR-1 document. Choose the type manually." }],
      status: "unreadable"
    };
  }
  const fields = extractFields(docType, text);
  const checks = runChecks(docType, fields, org, others, today);
  return { docType, fields, checks, status: overallStatus(fields, checks) };
}

