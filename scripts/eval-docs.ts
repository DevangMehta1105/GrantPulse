/**
 * Module A evaluation: how well does the document checker work on images, not just clean text?
 *
 *   npm run eval:docs            (about 5 minutes; first run downloads the Tesseract English model)
 *
 * 1. Builds the SYNTHETIC sample documents (src/lib/docs/samples.ts) for two organisations,
 *    every document type and every tampering variant.
 * 2. Draws each one as a certificate image and makes noisy copies (blur, rotation, low contrast,
 *    JPEG compression, and a "phone photo" mix of blur, low contrast and JPEG; no rotation).
 * 3. Reads every image with Tesseract (same settings as the app, including deskew) and runs analyzeDocument.
 * 4. Writes data/eval/results.csv (one row per image), data/eval/summary.md (tables) and two charts.
 *
 * Ground truth comes from running analyzeDocument on the sample's source text, so OCR is the only
 * thing that differs between "truth" and "measured".
 */
import sharp from "sharp";
import { createWorker } from "tesseract.js";
import { mkdirSync, writeFileSync } from "node:fs";
import { analyzeDocument, type CheckedDocType, type DocStatus, type OrgContext } from "../src/lib/docs/analyze.ts";
import { makeSampleText, type SampleVariant } from "../src/lib/docs/samples.ts";
import { normalizeOrgName } from "../src/lib/docs/checks.ts";
import { deskewOptions } from "../src/lib/docs/ocr-settings.ts";

// --no-deskew reproduces the results from before deskewing was added (kept in data/eval/no-deskew/).
const DESKEW = !process.argv.includes("--no-deskew");
const OUT = DESKEW ? "data/eval" : "data/eval/no-deskew";
/** Same deskew as the app: measure the skew on a copy at most 1000 px wide, then straighten. */
async function recognizeOptionsFor(img: Buffer) {
  if (!DESKEW) return {};
  const { data, info } = await sharp(img).greyscale().resize({ width: 1000, withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true });
  return deskewOptions(data, info.width, info.height, info.channels);
}
const TODAY = new Date("2026-11-22T12:00:00"); // fixed so results are reproducible
const ORGS: OrgContext[] = [
  { name: "Asha Vidya Trust", entityType: "Trust", state: "Maharashtra" },
  { name: "Greenleaf Agro Pvt Ltd", entityType: "Private Limited", state: "Karnataka" }
];
const TYPES: CheckedDocType[] = ["PAN_CARD", "GSTIN_CERTIFICATE", "UDYAM_CERTIFICATE", "CSR1_CERTIFICATE", "12A_REGISTRATION", "80G_REGISTRATION"];
const VARIANTS: SampleVariant[] = ["valid", "bad_checksum", "wrong_pan", "wrong_name", "expired"];
const EXPECTED: Record<SampleVariant, DocStatus> = { valid: "valid", bad_checksum: "mismatch", wrong_pan: "mismatch", wrong_name: "mismatch", expired: "expired" };

/** Same exclusions as tests/docs-checks.test.ts: combinations the sample generator can't tamper. */
function applies(t: CheckedDocType, v: SampleVariant): boolean {
  if (v === "expired") return t === "12A_REGISTRATION" || t === "80G_REGISTRATION";
  if (v === "wrong_pan") return !(t === "PAN_CARD" || t === "CSR1_CERTIFICATE" || t === "UDYAM_CERTIFICATE");
  return true;
}

type Img = ReturnType<typeof sharp>;
type Noise = { id: string; label: string; apply: (img: Img) => Img };
const rotate = (deg: number) => (i: Img) => i.rotate(deg, { background: "#ffffff" });
const NOISES: Noise[] = [
  { id: "clean", label: "Clean", apply: i => i },
  { id: "blur1", label: "Blur σ=1.5", apply: i => i.blur(1.5) },
  { id: "blur2", label: "Blur σ=3", apply: i => i.blur(3) },
  { id: "rot3", label: "Rotation 3°", apply: rotate(3) },
  { id: "rot8", label: "Rotation 8°", apply: rotate(8) },
  { id: "contrast", label: "Low contrast", apply: i => i.linear(0.3, 160) },
  { id: "jpeg", label: "JPEG quality 8", apply: i => i.jpeg({ quality: 8 }) },
  { id: "phone", label: "Phone photo (mix)", apply: i => i.blur(1.2).linear(0.6, 80).jpeg({ quality: 25 }) }
];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Draws the sample text as a simple certificate: border, centred title lines, left-aligned body. */
function certificateSvg(text: string): string {
  const lines = text.split("\n");
  const W = 1240, lh = 44, H = 160 + lines.length * lh;
  const body = lines.map((l, i) => {
    const centred = i < 4 && !/:/.test(l);
    const size = i === 0 ? 20 : centred ? 30 : 26;
    const weight = centred ? "bold" : "normal";
    return `<text x="${centred ? W / 2 : 90}" y="${110 + i * lh}" font-family="Arial" font-size="${size}" font-weight="${weight}" text-anchor="${centred ? "middle" : "start"}">${esc(l)}</text>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#fffdf6"/><rect x="30" y="30" width="${W - 60}" height="${H - 60}" fill="none" stroke="#1d3a6b" stroke-width="6"/>${body}</svg>`;
}

async function renderNoisy(text: string, noise: Noise): Promise<Buffer> {
  const clean = await sharp(Buffer.from(certificateSvg(text))).flatten({ background: "#ffffff" }).png().toBuffer();
  return noise.apply(sharp(clean)).toBuffer();
}

interface Row {
  org: string; docType: CheckedDocType; variant: SampleVariant; noise: string;
  typeOk: boolean; idOk: boolean; nameOk: boolean; trueId: string; readId: string;
  expected: DocStatus; textStatus: DocStatus; ocrStatus: DocStatus; confidence: number;
}

const pct = (n: number, d: number) => (d ? `${((100 * n) / d).toFixed(1)}%` : "–");

async function main() {
  mkdirSync("data/eval/examples", { recursive: true });
  mkdirSync("data/eval/.cache", { recursive: true });
  mkdirSync(OUT, { recursive: true });
  const worker = await createWorker("eng", undefined, { cachePath: "data/eval/.cache" });
  const rows: Row[] = [];
  const started = Date.now();

  for (const org of ORGS) {
    const pan = analyzeDocument(makeSampleText("PAN_CARD", org, "valid", TODAY), org, {}, undefined, TODAY).fields.id!;
    for (const docType of TYPES) for (const variant of VARIANTS) {
      if (!applies(docType, variant)) continue;
      const text = makeSampleText(docType, org, variant, TODAY);
      const truth = analyzeDocument(text, org, { pan }, undefined, TODAY);
      for (const noise of NOISES) {
        const img = await renderNoisy(text, noise);
        if (DESKEW && org === ORGS[0] && docType === "GSTIN_CERTIFICATE" && variant === "valid") {
          writeFileSync(`data/eval/examples/gst_${noise.id}.${noise.id === "jpeg" || noise.id === "phone" ? "jpg" : "png"}`, img);
        }
        const { data } = await worker.recognize(img, await recognizeOptionsFor(img));
        const r = analyzeDocument(data.text, org, { pan }, undefined, TODAY);
        rows.push({
          org: org.name, docType, variant, noise: noise.id,
          typeOk: r.docType === docType,
          idOk: !!r.fields.id && r.fields.id === truth.fields.id,
          nameOk: !!r.fields.name && normalizeOrgName(r.fields.name) === normalizeOrgName(truth.fields.name ?? ""),
          trueId: truth.fields.id ?? "", readId: r.fields.id ?? "",
          expected: EXPECTED[variant], textStatus: truth.status, ocrStatus: r.status, confidence: Math.round(data.confidence)
        });
      }
      process.stdout.write(`\r${rows.length} images read (${Math.round((Date.now() - started) / 1000)} s)   `);
    }
  }
  await worker.terminate();
  console.log();

  // ---- results.csv -------------------------------------------------------------------------
  const cols = Object.keys(rows[0]) as (keyof Row)[];
  writeFileSync(`${OUT}/results.csv`, [cols.join(","), ...rows.map(r => cols.map(c => `"${String(r[c])}"`).join(","))].join("\n") + "\n");

  // ---- summary tables ----------------------------------------------------------------------
  const flagged = (s: DocStatus) => s !== "valid" && s !== "expiring";
  const md: string[] = [
    "# Module A evaluation: document checker on synthetic images",
    "",
    `Generated by \`npm run eval:docs\` on ${new Date().toISOString().slice(0, 10)} (reference date ${TODAY.toISOString().slice(0, 10)}). ` +
    `${ORGS.length} organisations × ${TYPES.length} document types × applicable tampering variants = ${rows.length / NOISES.length} documents, ` +
    `each in ${NOISES.length} image conditions = ${rows.length} OCR runs. All documents are synthetic. ` +
    (DESKEW ? "Deskew **on**, as in the app (skew measured by `src/lib/docs/deskew.ts`, then straightened). Results without deskew: [no-deskew/summary.md](no-deskew/summary.md)." : "Deskew **off**: the results from before deskewing was added (`npm run eval:docs -- --no-deskew`)."),
    "",
    "## 1. OCR field accuracy by image condition",
    "",
    "| Condition | Doc type classified | Registration number exact | Name exact | Mean OCR confidence |",
    "|---|---|---|---|---|"
  ];
  const acc: { label: string; id: number; name: number }[] = [];
  for (const n of NOISES) {
    const g = rows.filter(r => r.noise === n.id);
    const c = (f: (r: Row) => boolean) => g.filter(f).length;
    md.push(`| ${n.label} | ${pct(c(r => r.typeOk), g.length)} | ${pct(c(r => r.idOk), g.length)} | ${pct(c(r => r.nameOk), g.length)} | ${Math.round(g.reduce((s, r) => s + r.confidence, 0) / g.length)} |`);
    acc.push({ label: n.label, id: (100 * c(r => r.idOk)) / g.length, name: (100 * c(r => r.nameOk)) / g.length });
  }

  md.push("", "## 2. Registration-number accuracy by document type (all conditions)", "", "| Document type | Number exact |", "|---|---|");
  for (const t of TYPES) {
    const g = rows.filter(r => r.docType === t);
    md.push(`| ${t} | ${pct(g.filter(r => r.idOk).length, g.length)} |`);
  }

  const variantTable = (title: string, g: Row[]) => {
    md.push("", title, "", "| Variant | Expected | Text only (upper bound) | Clean image | All noisy images | Missed (judged valid) | Unreadable |", "|---|---|---|---|---|---|---|");
    const det: { label: string; values: number[] }[] = [];
    for (const v of VARIANTS) {
      const vr = g.filter(r => r.variant === v);
      if (!vr.length) continue;
      const ok = (rs: Row[], key: "textStatus" | "ocrStatus") => v === "valid"
        ? rs.filter(r => !flagged(r[key])).length // for valid docs, "correct" = not flagged
        : rs.filter(r => r[key] === r.expected).length;
      const textRows = vr.filter(r => r.noise === "clean"); // the text result is the same for every noise
      const clean = vr.filter(r => r.noise === "clean");
      const noisy = vr.filter(r => r.noise !== "clean");
      md.push(`| ${v} | ${EXPECTED[v]} | ${pct(ok(textRows, "textStatus"), textRows.length)} | ${pct(ok(clean, "ocrStatus"), clean.length)} | ${pct(ok(noisy, "ocrStatus"), noisy.length)} | ` +
        `${v === "valid" ? "–" : pct(vr.filter(r => !flagged(r.ocrStatus)).length, vr.length)} | ${pct(vr.filter(r => r.ocrStatus === "unreadable").length, vr.length)} |`);
      det.push({ label: v, values: NOISES.map(n => { const x = vr.filter(r => r.noise === n.id); return (100 * ok(x, "ocrStatus")) / x.length; }) });
    }
    return det;
  };
  const det = variantTable("## 3. Correct verdict per tampering variant\n\nFor `valid` the column is the share **not** flagged (1 − false-alarm rate); for the others it is the share given the expected status.", rows);
  md.push("", "Per condition (correct verdict):", "", `| Variant | ${NOISES.map(n => n.label).join(" | ")} |`, `|---|${NOISES.map(() => "---").join("|")}|`);
  for (const d of det) md.push(`| ${d.label} | ${d.values.map(v => `${v.toFixed(0)}%`).join(" | ")} |`);

  const wrongIds = rows.filter(r => !r.idOk && r.readId).slice(0, 15);
  md.push("", "## 4. Sample of misread numbers", "", "| Doc | Variant | Condition | True | Read |", "|---|---|---|---|---|",
    ...wrongIds.map(r => `| ${r.docType} | ${r.variant} | ${r.noise} | ${r.trueId} | ${r.readId} |`));
  md.push("", "## Notes", "",
    "- A misread number usually turns a valid document into `mismatch` (checksum or cross-check fails) or `unreadable`. That is a false alarm, not a missed fraud: OCR errors make the checker stricter, not more lenient.",
    "- The checks prove a number is well-formed and consistent, never that it was issued.",
    "- Example images for one GST certificate are in `data/eval/examples/`.");
  writeFileSync(`${OUT}/summary.md`, md.join("\n") + "\n");

  // ---- charts ------------------------------------------------------------------------------
  await chart(`${OUT}/ocr_accuracy.png`, "OCR field accuracy by image condition", acc.map(a => a.label), [
    { name: "Registration number", color: "#2a6fdb", values: acc.map(a => a.id) },
    { name: "Name", color: "#e8912d", values: acc.map(a => a.name) }
  ]);
  const palette = ["#2a6fdb", "#e8912d", "#3aa676", "#c4473a", "#8a5cc2"];
  await chart(`${OUT}/detection.png`, "Correct verdict per tampering variant", NOISES.map(n => n.label),
    det.map((d, i) => ({ name: d.label, color: palette[i], values: d.values })));

  console.log(`Wrote ${OUT}/results.csv, summary.md, ocr_accuracy.png, detection.png`);
}

/** Minimal grouped bar chart (0–100%) rendered to PNG through sharp; no chart library needed. */
async function chart(file: string, title: string, groups: string[], series: { name: string; color: string; values: number[] }[]) {
  const W = 1200, H = 560, L = 70, R = 20, T = 70, B = 110;
  const gw = (W - L - R) / groups.length, bw = (gw * 0.8) / series.length;
  const y = (v: number) => T + (H - T - B) * (1 - v / 100);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="Arial"><rect width="100%" height="100%" fill="#fff"/>`;
  s += `<text x="${W / 2}" y="32" font-size="22" font-weight="bold" text-anchor="middle">${esc(title)}</text>`;
  for (const t of [0, 25, 50, 75, 100]) s += `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="#e3e3e3"/><text x="${L - 8}" y="${y(t) + 5}" font-size="14" text-anchor="end" fill="#555">${t}%</text>`;
  groups.forEach((g, gi) => {
    series.forEach((se, si) => {
      const x = L + gi * gw + gw * 0.1 + si * bw;
      s += `<rect x="${x}" y="${y(se.values[gi])}" width="${bw - 2}" height="${y(0) - y(se.values[gi])}" fill="${se.color}"/>`;
    });
    s += `<text x="${L + gi * gw + gw / 2}" y="${H - B + 22}" font-size="14" text-anchor="middle">${esc(g)}</text>`;
  });
  series.forEach((se, i) => {
    const x = L + i * 200;
    s += `<rect x="${x}" y="${H - 45}" width="16" height="16" fill="${se.color}"/><text x="${x + 22}" y="${H - 32}" font-size="15">${esc(se.name)}</text>`;
  });
  await sharp(Buffer.from(s + "</svg>")).png().toFile(file);
}

main().catch(e => { console.error(e); process.exit(1); });
