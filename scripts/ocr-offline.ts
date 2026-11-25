/**
 * Puts the OCR engine and its English model in public/tesseract/, so OCR in the browser works
 * without internet (e.g. a viva on a laptop). Runs automatically before `npm run dev` and only
 * fills in missing files. The folder is git-ignored (about 30 MB); if it is missing, the app
 * falls back to downloading the same files from the jsDelivr CDN.
 *
 *   npm run ocr:offline
 *
 * The model is Tesseract.js's default (eng, 4.0.0_best_int), the same one the module A evaluation
 * measured: it is copied from data/eval/.cache/ when present, otherwise downloaded once.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const OUT = "public/tesseract";
const MODEL_URL = "https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz";
const EVAL_CACHE = "data/eval/.cache/eng.traineddata";

mkdirSync(OUT, { recursive: true });
let copied = 0;
const copy = (from: string, name: string) => {
  if (existsSync(`${OUT}/${name}`)) return;
  copyFileSync(from, `${OUT}/${name}`);
  copied++;
};

copy("node_modules/tesseract.js/dist/worker.min.js", "worker.min.js");
// All core builds: Tesseract.js picks one to suit the browser (SIMD or not).
for (const f of readdirSync("node_modules/tesseract.js-core").filter(f => f.endsWith(".wasm.js"))) copy(`node_modules/tesseract.js-core/${f}`, f);

async function model() {
  const target = `${OUT}/eng.traineddata`;
  if (existsSync(target)) return;
  if (existsSync(EVAL_CACHE)) return copy(EVAL_CACHE, "eng.traineddata");
  try {
    const res = await fetch(MODEL_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    writeFileSync(target, gunzipSync(Buffer.from(await res.arrayBuffer())));
    copied++;
  } catch (e) {
    // Never block `npm run dev`: without the model the app uses the CDN, as before.
    console.warn(`ocr:offline: could not download the English model (${(e as Error).message}). OCR will use the CDN until you run "npm run ocr:offline" with internet.`);
  }
}

await model();
if (copied) console.log(`ocr:offline: ${copied} file(s) placed in ${OUT}/ (OCR now works offline).`);
