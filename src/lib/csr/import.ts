/**
 * Module C, step 1: the raw CSR project CSV → a compact table the app and the evaluation share.
 *
 * One output row = one company × financial year × cause × state, with the number of projects
 * and the amount spent (₹ lakh). Districts are dropped: two thirds of rows have none and some
 * are wrong for their state (see data/csr/README.md), so matching uses states only.
 */
import { causeOf, fyOf, normaliseState } from "./causes.ts";

export interface CsrCompany {
  cin: string;
  /** The name in the company's latest year (names vary slightly across years). */
  name: string;
}

/** [company, year, cause, state, projects, spentLakh]; the first four are indexes into the lists below. */
export type CsrRow = [number, number, number, number, number, number];

export interface CsrData {
  source: string;
  years: string[];
  causes: string[];
  states: string[];
  companies: CsrCompany[];
  rows: CsrRow[];
}

/** RFC 4180 CSV: quoted fields may contain commas, quotes ("") and line breaks. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field !== "" || row.length > 0) { row.push(field); rows.push(row); }
  return rows.filter((r) => !(r.length === 1 && r[0] === ""));
}

export interface ImportReport {
  projectRows: number;
  skipped: { row: number; reason: string }[];
}

const REQUIRED = ["year", "state_name", "development_sector", "company_name", "cin", "amount_spent_in_lakhs"];

export function importCsr(csvText: string, source: string): { data: CsrData; report: ImportReport } {
  const [header, ...body] = parseCsv(csvText);
  const col = Object.fromEntries(header.map((h, i) => [h.trim(), i]));
  for (const name of REQUIRED) if (!(name in col)) throw new Error(`CSR CSV is missing the column "${name}"`);

  const index = (list: string[], map: Map<string, number>, key: string) => {
    let i = map.get(key);
    if (i === undefined) { i = list.length; list.push(key); map.set(key, i); }
    return i;
  };
  const years: string[] = [], causes: string[] = [], states: string[] = [], cins: string[] = [];
  const yearIx = new Map<string, number>(), causeIx = new Map<string, number>(), stateIx = new Map<string, number>(), cinIx = new Map<string, number>();
  const latestName = new Map<string, { fy: string; name: string }>();
  const sums = new Map<string, CsrRow>();
  const skipped: ImportReport["skipped"] = [];

  body.forEach((r, n) => {
    const rowNo = n + 2; // 1-based, after the header
    if (r.length !== header.length) { skipped.push({ row: rowNo, reason: `has ${r.length} fields, expected ${header.length}` }); return; }
    const cin = r[col.cin].trim().toUpperCase();
    const name = r[col.company_name].trim();
    if (!cin) { skipped.push({ row: rowNo, reason: "no CIN" }); return; }
    const spent = Number(r[col.amount_spent_in_lakhs]);
    if (!Number.isFinite(spent) || spent < 0) { skipped.push({ row: rowNo, reason: `amount spent "${r[col.amount_spent_in_lakhs]}"` }); return; }
    const fy = fyOf(r[col.year]);
    const key = [index(cins, cinIx, cin), index(years, yearIx, fy), index(causes, causeIx, causeOf(r[col.development_sector])), index(states, stateIx, normaliseState(r[col.state_name]))] as const;
    const k = key.join("|");
    const acc = sums.get(k) ?? [...key, 0, 0];
    acc[4] += 1;
    acc[5] += spent;
    sums.set(k, acc);
    const prev = latestName.get(cin);
    if (!prev || fy >= prev.fy) latestName.set(cin, { fy, name });
  });

  // Sort the vocabularies so the file is stable whatever the CSV order, then remap the rows.
  const order = (list: string[]) => {
    const sorted = [...list].sort();
    const remap = list.map((v) => sorted.indexOf(v));
    return { sorted, remap };
  };
  const y = order(years), c = order(causes), s = order(states), co = order(cins);
  const rows = [...sums.values()]
    .map((r): CsrRow => [co.remap[r[0]], y.remap[r[1]], c.remap[r[2]], s.remap[r[3]], r[4], Math.round(r[5] * 100) / 100])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]);

  return {
    data: {
      source,
      years: y.sorted,
      causes: c.sorted,
      states: s.sorted,
      companies: co.sorted.map((cin) => ({ cin, name: latestName.get(cin)!.name })),
      rows,
    },
    report: { projectRows: body.length, skipped },
  };
}
