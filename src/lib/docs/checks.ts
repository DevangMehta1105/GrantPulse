/**
 * Offline validation of Indian registration numbers.
 *
 * Every check here uses a published format or checksum algorithm. Passing them shows a number
 * is WELL-FORMED and CONSISTENT with the other documents and the profile. It does NOT show the
 * number was actually issued; that needs the issuing authority (out of scope, see PLAN.md).
 *
 * This file has no imports so it can be unit-tested with `node --test`.
 */

export type CheckStatus = "pass" | "fail" | "warn";

export interface CheckResult {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
}

const pass = (id: string, label: string, detail: string): CheckResult => ({ id, label, status: "pass", detail });
const fail = (id: string, label: string, detail: string): CheckResult => ({ id, label, status: "fail", detail });
const warn = (id: string, label: string, detail: string): CheckResult => ({ id, label, status: "warn", detail });

// ---------------------------------------------------------------------------
// States
// ---------------------------------------------------------------------------

/** GST state codes (first two digits of a GSTIN). */
export const GST_STATE_CODES: Record<string, string> = {
  "01": "Jammu and Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh",
  "05": "Uttarakhand", "06": "Haryana", "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh",
  "10": "Bihar", "11": "Sikkim", "12": "Arunachal Pradesh", "13": "Nagaland", "14": "Manipur",
  "15": "Mizoram", "16": "Tripura", "17": "Meghalaya", "18": "Assam", "19": "West Bengal",
  "20": "Jharkhand", "21": "Odisha", "22": "Chhattisgarh", "23": "Madhya Pradesh", "24": "Gujarat",
  "25": "Dadra and Nagar Haveli and Daman and Diu", "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra", "28": "Andhra Pradesh", "29": "Karnataka", "30": "Goa", "31": "Lakshadweep",
  "32": "Kerala", "33": "Tamil Nadu", "34": "Puducherry", "35": "Andaman and Nicobar Islands",
  "36": "Telangana", "37": "Andhra Pradesh", "38": "Ladakh", "97": "Other Territory", "99": "Centre Jurisdiction"
};

/** Two-letter state codes used in CIN and Udyam numbers. Some states have more than one code in use. */
export const LETTER_STATE_CODES: Record<string, string> = {
  JK: "Jammu and Kashmir", HP: "Himachal Pradesh", PB: "Punjab", CH: "Chandigarh", UK: "Uttarakhand",
  UR: "Uttarakhand", HR: "Haryana", DL: "Delhi", RJ: "Rajasthan", UP: "Uttar Pradesh", BR: "Bihar",
  SK: "Sikkim", AR: "Arunachal Pradesh", NL: "Nagaland", MN: "Manipur", MZ: "Mizoram", TR: "Tripura",
  ML: "Meghalaya", AS: "Assam", WB: "West Bengal", JH: "Jharkhand", OR: "Odisha", OD: "Odisha",
  CT: "Chhattisgarh", CG: "Chhattisgarh", MP: "Madhya Pradesh", GJ: "Gujarat", DD: "Dadra and Nagar Haveli and Daman and Diu",
  DN: "Dadra and Nagar Haveli and Daman and Diu", MH: "Maharashtra", AP: "Andhra Pradesh", KA: "Karnataka",
  GA: "Goa", LD: "Lakshadweep", KL: "Kerala", TN: "Tamil Nadu", PY: "Puducherry", AN: "Andaman and Nicobar Islands",
  TG: "Telangana", TS: "Telangana", LA: "Ladakh"
};

export function normalizeState(s: string): string {
  return s.toLowerCase().replace(/&/g, "and").replace(/[^a-z]/g, "");
}

export function sameState(a: string, b: string): boolean {
  return !!a && !!b && normalizeState(a) === normalizeState(b);
}

// ---------------------------------------------------------------------------
// GSTIN
// ---------------------------------------------------------------------------

const BASE36 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z][A-Z][0-9A-Z]$/;

/** Computes the 15th (check) character of a GSTIN from its first 14 characters. */
export function gstinCheckChar(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const value = BASE36.indexOf(first14[i]);
    if (value < 0) throw new Error(`Invalid GSTIN character "${first14[i]}"`);
    const product = value * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return BASE36[(36 - (sum % 36)) % 36];
}

export interface GstinParts {
  stateCode: string;
  stateName?: string;
  pan: string;
  entityNumber: string;
}

export function parseGstin(gstin: string): GstinParts | null {
  const g = gstin.trim().toUpperCase();
  if (!GSTIN_REGEX.test(g)) return null;
  return { stateCode: g.slice(0, 2), stateName: GST_STATE_CODES[g.slice(0, 2)], pan: g.slice(2, 12), entityNumber: g[12] };
}

export function validateGstin(gstin: string): CheckResult[] {
  const g = gstin.trim().toUpperCase();
  if (!GSTIN_REGEX.test(g)) {
    return [fail("gstin.format", "GSTIN format", `"${g}" is not 15 characters in the GSTIN pattern (2 digits, PAN, entity number, letter, check character).`)];
  }
  const out: CheckResult[] = [pass("gstin.format", "GSTIN format", "15 characters in the expected pattern.")];
  const state = GST_STATE_CODES[g.slice(0, 2)];
  out.push(state
    ? pass("gstin.state", "GSTIN state code", `State code ${g.slice(0, 2)} is ${state}.`)
    : fail("gstin.state", "GSTIN state code", `State code ${g.slice(0, 2)} is not a GST state code.`));
  const expected = gstinCheckChar(g.slice(0, 14));
  out.push(expected === g[14]
    ? pass("gstin.checksum", "GSTIN check character", "The check character matches the other 14 characters.")
    : fail("gstin.checksum", "GSTIN check character", `The last character should be "${expected}" but is "${g[14]}". The number is mistyped or invented.`));
  out.push(...validatePan(g.slice(2, 12), "gstin.pan", "PAN inside GSTIN"));
  return out;
}

// ---------------------------------------------------------------------------
// PAN
// ---------------------------------------------------------------------------

export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

/** 4th character of a PAN: the holder's status. */
export const PAN_HOLDER_TYPES: Record<string, string> = {
  P: "Individual", C: "Company", H: "Hindu Undivided Family", F: "Firm / LLP", A: "Association of Persons",
  T: "Trust", B: "Body of Individuals", L: "Local Authority", J: "Artificial Juridical Person", G: "Government"
};

/** Which PAN holder types are expected for each organisation type in the profile. */
export const EXPECTED_PAN_TYPES: Record<string, string[]> = {
  "Private Limited": ["C"],
  "Section 8": ["C"],
  LLP: ["F"],
  Partnership: ["F"],
  Trust: ["T"],
  Society: ["A", "T"],
  Proprietorship: ["P"]
};

export function validatePan(pan: string, idPrefix = "pan", labelPrefix = "PAN"): CheckResult[] {
  const p = pan.trim().toUpperCase();
  if (!PAN_REGEX.test(p)) {
    return [fail(`${idPrefix}.format`, `${labelPrefix} format`, `"${p}" is not 5 letters, 4 digits and 1 letter.`)];
  }
  const holder = PAN_HOLDER_TYPES[p[3]];
  return [
    pass(`${idPrefix}.format`, `${labelPrefix} format`, "5 letters, 4 digits and 1 letter."),
    holder
      ? pass(`${idPrefix}.holder`, `${labelPrefix} holder type`, `4th character "${p[3]}" means ${holder}.`)
      : fail(`${idPrefix}.holder`, `${labelPrefix} holder type`, `4th character "${p[3]}" is not a valid PAN holder type.`)
  ];
}

const NAME_PREFIXES = /^(the|m\/s\.?|messrs\.?|shri|sri|smt\.?)\s+/i;

/** For non-individual PANs the 5th character is the first letter of the holder's name. */
export function checkPanMatchesProfile(pan: string, entityType: string, orgName: string): CheckResult[] {
  const p = pan.trim().toUpperCase();
  if (!PAN_REGEX.test(p)) return [];
  const out: CheckResult[] = [];
  const expected = EXPECTED_PAN_TYPES[entityType];
  if (expected) {
    out.push(expected.includes(p[3])
      ? pass("pan.entity", "PAN matches organisation type", `"${p[3]}" (${PAN_HOLDER_TYPES[p[3]]}) fits a ${entityType}.`)
      : fail("pan.entity", "PAN matches organisation type", `A ${entityType} should have a PAN with 4th character ${expected.join(" or ")}, but this one has "${p[3]}" (${PAN_HOLDER_TYPES[p[3]] ?? "unknown"}).`));
  }
  if (p[3] !== "P" && orgName) {
    const initial = orgName.trim().replace(NAME_PREFIXES, "").charAt(0).toUpperCase();
    if (initial) {
      out.push(initial === p[4]
        ? pass("pan.initial", "PAN name initial", `5th character "${p[4]}" matches the first letter of "${orgName}".`)
        : warn("pan.initial", "PAN name initial", `5th character is "${p[4]}" but "${orgName}" starts with "${initial}". Check the PAN belongs to this organisation.`));
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// CIN
// ---------------------------------------------------------------------------

export const CIN_REGEX = /^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$/;

export const CIN_COMPANY_TYPES: Record<string, string> = {
  PLC: "Public limited company", PTC: "Private limited company", OPC: "One person company",
  NPL: "Not-for-profit licence company (Section 8)", GOI: "Central government company", SGC: "State government company",
  FLC: "Financial lease company", GAP: "Public company limited by guarantee", GAT: "Private company limited by guarantee",
  ULL: "Public unlimited company", ULT: "Private unlimited company", FTC: "Subsidiary of a foreign company"
};

const EXPECTED_CIN_TYPES: Record<string, string[]> = {
  "Private Limited": ["PTC", "OPC"],
  "Section 8": ["NPL", "GAP", "GAT"]
};

export function validateCin(cin: string, entityType?: string, currentYear = new Date().getFullYear()): CheckResult[] {
  const c = cin.trim().toUpperCase();
  if (!CIN_REGEX.test(c)) {
    return [fail("cin.format", "CIN format", `"${c}" is not 21 characters in the CIN pattern.`)];
  }
  const out: CheckResult[] = [pass("cin.format", "CIN format", "21 characters in the expected pattern.")];
  const state = LETTER_STATE_CODES[c.slice(6, 8)];
  out.push(state
    ? pass("cin.state", "CIN state code", `"${c.slice(6, 8)}" is ${state}.`)
    : fail("cin.state", "CIN state code", `"${c.slice(6, 8)}" is not a known state code.`));
  const year = Number(c.slice(8, 12));
  out.push(year >= 1850 && year <= currentYear
    ? pass("cin.year", "CIN year of incorporation", `Incorporated in ${year}.`)
    : fail("cin.year", "CIN year of incorporation", `Year ${year} is not possible.`));
  const type = c.slice(12, 15);
  const typeName = CIN_COMPANY_TYPES[type];
  out.push(typeName
    ? pass("cin.type", "CIN company type", `"${type}" is a ${typeName}.`)
    : fail("cin.type", "CIN company type", `"${type}" is not a known company type code.`));
  const expected = entityType ? EXPECTED_CIN_TYPES[entityType] : undefined;
  if (expected && typeName) {
    out.push(expected.includes(type)
      ? pass("cin.entity", "CIN matches organisation type", `"${type}" fits a ${entityType}.`)
      : fail("cin.entity", "CIN matches organisation type", `A ${entityType} should have type ${expected.join(" or ")}, not "${type}".`));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Udyam, CSR-1, 12A / 80G
// ---------------------------------------------------------------------------

export const UDYAM_REGEX = /^UDYAM-([A-Z]{2})-([0-9]{2})-([0-9]{7})$/;

export function validateUdyam(udyam: string): CheckResult[] {
  const u = udyam.trim().toUpperCase();
  const m = u.match(UDYAM_REGEX);
  if (!m) return [fail("udyam.format", "Udyam number format", `"${u}" is not in the form UDYAM-XX-00-0000000.`)];
  const state = LETTER_STATE_CODES[m[1]];
  return [
    pass("udyam.format", "Udyam number format", "UDYAM-XX-00-0000000."),
    state
      ? pass("udyam.state", "Udyam state code", `"${m[1]}" is ${state}.`)
      : fail("udyam.state", "Udyam state code", `"${m[1]}" is not a known state code.`)
  ];
}

export const CSR1_REGEX = /^CSR[0-9]{8}$/;

export function validateCsr1(n: string): CheckResult[] {
  const c = n.trim().toUpperCase();
  return [CSR1_REGEX.test(c)
    ? pass("csr1.format", "CSR-1 number format", "CSR followed by 8 digits.")
    : fail("csr1.format", "CSR-1 number format", `"${c}" is not CSR followed by 8 digits.`)];
}

/**
 * 12A / 12AB / 80G Unique Registration Number (issued from 2021): the trust's PAN (10),
 * a section code letter, a 4-digit year and a serial digit, e.g. AAATB1234CE20214.
 */
export const URN_REGEX = /^([A-Z]{5}[0-9]{4}[A-Z])([A-Z])([0-9]{4})([0-9])$/;

export function validateUrn(urn: string, idPrefix: string, label: string): CheckResult[] {
  const u = urn.trim().toUpperCase();
  const m = u.match(URN_REGEX);
  if (!m) return [fail(`${idPrefix}.format`, `${label} format`, `"${u}" is not a 16-character URN (PAN, section letter, year, serial).`)];
  return [
    pass(`${idPrefix}.format`, `${label} format`, "16 characters: PAN, section letter, year and serial."),
    ...validatePan(m[1], `${idPrefix}.pan`, `PAN inside ${label}`)
  ];
}

export function urnPan(urn: string): string | null {
  const m = urn.trim().toUpperCase().match(URN_REGEX);
  return m ? m[1] : null;
}

// ---------------------------------------------------------------------------
// Validity periods (12A / 80G orders state "AY 2022-23 to AY 2026-27")
// ---------------------------------------------------------------------------

/**
 * Finds a validity period written as assessment years and returns the last day it covers.
 * AY 2026-27 covers income of FY 2025-26, so registration valid "up to AY 2026-27" lapses after 31 March 2026.
 */
export function parseAyValidity(text: string): { fromAy: string; toAy: string; expiresOn: string } | null {
  const ay = String.raw`A\.?\s?Y\.?\s*(\d{4})\s*[-–]\s*(\d{2,4})`;
  const re = new RegExp(`${ay}\\s*(?:to|till|upto|up to|[-–])\\s*${ay}`, "i");
  const m = text.match(re);
  if (!m) return null;
  const toStart = Number(m[3]);
  return {
    fromAy: `${m[1]}-${m[2].slice(-2)}`,
    toAy: `${m[3]}-${m[4].slice(-2)}`,
    expiresOn: `${toStart}-03-31`
  };
}

export function checkExpiry(expiresOn: string, today = new Date(), warnDays = 180): CheckResult {
  const end = new Date(`${expiresOn}T23:59:59`);
  const days = Math.floor((end.getTime() - today.getTime()) / 86_400_000);
  if (days < 0) return fail("validity", "Validity", `Expired on ${expiresOn}. Renewal is needed before applying.`);
  if (days <= warnDays) return warn("validity", "Validity", `Expires on ${expiresOn} (${days} days left). Start the renewal now.`);
  return pass("validity", "Validity", `Valid until ${expiresOn}.`);
}

// ---------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------

const LEGAL_SUFFIXES = /\b(private|pvt|limited|ltd|llp|co|company|the|m\/s|messrs)\b\.?/g;

export function normalizeOrgName(name: string): string {
  return name.toLowerCase().replace(/&/g, " and ").replace(/[.,()'"-]/g, " ")
    .replace(LEGAL_SUFFIXES, " ").replace(/\s+/g, " ").trim();
}

/** Jaro-Winkler similarity, 0 (different) to 1 (identical). */
export function jaroWinkler(a: string, b: string): number {
  if (a === b) return 1;
  if (!a.length || !b.length) return 0;
  const range = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const aMatch = new Array(a.length).fill(false);
  const bMatch = new Array(b.length).fill(false);
  let matches = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = Math.max(0, i - range); j < Math.min(b.length, i + range + 1); j++) {
      if (bMatch[j] || a[i] !== b[j]) continue;
      aMatch[i] = bMatch[j] = true;
      matches++;
      break;
    }
  }
  if (!matches) return 0;
  let t = 0;
  for (let i = 0, k = 0; i < a.length; i++) {
    if (!aMatch[i]) continue;
    while (!bMatch[k]) k++;
    if (a[i] !== b[k]) t++;
    k++;
  }
  const jaro = (matches / a.length + matches / b.length + (matches - t / 2) / matches) / 3;
  let prefix = 0;
  while (prefix < 4 && a[prefix] === b[prefix]) prefix++;
  return jaro + prefix * 0.1 * (1 - jaro);
}

export const NAME_MATCH_THRESHOLD = 0.9;

export function checkNameMatch(docName: string | undefined, orgName: string, id = "name"): CheckResult {
  if (!docName) return warn(id, "Name on document", "No name could be read from the document.");
  const score = jaroWinkler(normalizeOrgName(docName), normalizeOrgName(orgName));
  const pct = Math.round(score * 100);
  return score >= NAME_MATCH_THRESHOLD
    ? pass(id, "Name on document", `"${docName}" matches "${orgName}" (${pct}% similar).`)
    : fail(id, "Name on document", `"${docName}" does not match "${orgName}" (${pct}% similar, ${Math.round(NAME_MATCH_THRESHOLD * 100)}% needed).`);
}
