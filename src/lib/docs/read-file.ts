/**
 * Reads the text of an uploaded file entirely in the browser. The file is never sent to a server.
 *
 * - PDF with a text layer (downloaded from a portal): text is read directly with pdf.js.
 * - Scanned PDF or image: pages are rendered and read with Tesseract OCR.
 *
 * Tesseract's engine and English model are served from public/tesseract/ when present
 * (`npm run ocr:offline`, run automatically before `npm run dev`), so OCR works offline.
 * Otherwise they are downloaded from a CDN the first time (then cached by the browser).
 * Either way only the engine comes over the network; the document stays local.
 */

import { deskewOptions, recognizeOptions } from "./ocr-settings";

export type TextMethod = "pdf_text_layer" | "ocr";

export interface ReadResult {
  text: string;
  method: TextMethod;
  pages: number;
  /** Mean OCR word confidence 0-100; undefined for text-layer PDFs. */
  ocrConfidence?: number;
}

export type Progress = (message: string, fraction?: number) => void;

const MAX_PDF_PAGES = 3;
/** Fewer characters than this per page means the PDF is probably a scan. */
const MIN_TEXT_PER_PAGE = 40;

async function loadPdfJs() {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  }
  return pdfjs;
}

interface PositionedText { str: string; x: number; y: number }

/** pdf.js returns text fragments with positions; group them into lines top to bottom. */
function fragmentsToLines(items: PositionedText[]): string {
  const rows: { y: number; parts: PositionedText[] }[] = [];
  for (const it of items) {
    if (!it.str.trim()) continue;
    const row = rows.find(r => Math.abs(r.y - it.y) < 3);
    if (row) row.parts.push(it);
    else rows.push({ y: it.y, parts: [it] });
  }
  return rows
    .sort((a, b) => b.y - a.y)
    .map(r => r.parts.sort((a, b) => a.x - b.x).map(p => p.str).join(" ").replace(/\s+/g, " ").trim())
    .join("\n");
}

/** Base URL of the local OCR files if they are served, else null (then Tesseract uses its CDN). */
async function localOcrAssets(): Promise<string | null> {
  const base = `${window.location.origin}/tesseract`;
  try {
    const res = await fetch(`${base}/eng.traineddata`, { method: "HEAD" });
    return res.ok ? base : null;
  } catch {
    return null;
  }
}

/**
 * Measures the page's skew on a copy at most 1000 px wide (the angle doesn't depend on size) and
 * returns the matching recognize options. Falls back to Tesseract's own detection on any error.
 */
async function measureDeskew(image: HTMLCanvasElement | File) {
  try {
    const source = image instanceof File ? await createImageBitmap(image) : image;
    const scale = Math.min(1, 1000 / source.width);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(source.width * scale));
    canvas.height = Math.max(1, Math.round(source.height * scale));
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return recognizeOptions(0);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const gray = new Uint8Array(canvas.width * canvas.height);
    for (let i = 0; i < gray.length; i++) gray[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    return deskewOptions(gray, canvas.width, canvas.height, 1);
  } catch {
    return recognizeOptions(0);
  }
}

async function ocrImages(images: (HTMLCanvasElement | File)[], onProgress?: Progress): Promise<{ text: string; confidence: number }> {
  const { createWorker } = await import("tesseract.js");
  onProgress?.("Loading the OCR engine (first time only)…");
  const local = await localOcrAssets();
  const worker = await createWorker("eng", undefined, {
    // Local copies in public/tesseract/ (npm run ocr:offline) make OCR work without internet.
    // Absolute URLs: the worker runs from a blob URL, where relative paths don't resolve.
    ...(local ? { workerPath: `${local}/worker.min.js`, corePath: local, langPath: local, gzip: false } : {}),
    logger: m => {
      if (m.status === "recognizing text") onProgress?.("Reading text…", m.progress);
    }
  });
  try {
    const texts: string[] = [];
    let confSum = 0;
    for (let i = 0; i < images.length; i++) {
      onProgress?.(`Reading page ${i + 1} of ${images.length}…`);
      const { data } = await worker.recognize(images[i], await measureDeskew(images[i]));
      texts.push(data.text);
      confSum += data.confidence;
    }
    return { text: texts.join("\n"), confidence: Math.round(confSum / images.length) };
  } finally {
    await worker.terminate();
  }
}

async function readPdf(file: File, onProgress?: Progress): Promise<ReadResult> {
  const pdfjs = await loadPdfJs();
  onProgress?.("Opening PDF…");
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pageCount = Math.min(pdf.numPages, MAX_PDF_PAGES);

  const pageTexts: string[] = [];
  for (let n = 1; n <= pageCount; n++) {
    const page = await pdf.getPage(n);
    const content = await page.getTextContent();
    const items: PositionedText[] = [];
    for (const it of content.items) {
      if ("str" in it) items.push({ str: it.str, x: it.transform[4], y: it.transform[5] });
    }
    pageTexts.push(fragmentsToLines(items));
  }
  const text = pageTexts.join("\n");
  if (text.replace(/\s/g, "").length >= MIN_TEXT_PER_PAGE * pageCount) {
    return { text, method: "pdf_text_layer", pages: pageCount };
  }

  // Scanned PDF: render each page to a canvas at roughly 300 dpi and OCR it.
  onProgress?.("No text layer found; this looks like a scan. Running OCR…");
  const canvases: HTMLCanvasElement[] = [];
  for (let n = 1; n <= pageCount; n++) {
    const page = await pdf.getPage(n);
    const viewport = page.getViewport({ scale: 300 / 72 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser cannot render PDF pages.");
    await page.render({ canvasContext: ctx, canvas, viewport }).promise;
    canvases.push(canvas);
  }
  const ocr = await ocrImages(canvases, onProgress);
  return { text: ocr.text, method: "ocr", pages: pageCount, ocrConfidence: ocr.confidence };
}

export const ACCEPTED_FILE_TYPES = ".pdf,.png,.jpg,.jpeg,.webp";
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export async function readDocumentFile(file: File, onProgress?: Progress): Promise<ReadResult> {
  if (file.size > MAX_FILE_BYTES) throw new Error("The file is larger than 10 MB.");
  const name = file.name.toLowerCase();
  if (file.type === "application/pdf" || name.endsWith(".pdf")) return readPdf(file, onProgress);
  if (file.type.startsWith("image/") || /\.(png|jpe?g|webp)$/.test(name)) {
    const ocr = await ocrImages([file], onProgress);
    return { text: ocr.text, method: "ocr", pages: 1, ocrConfidence: ocr.confidence };
  }
  throw new Error("Upload a PDF, PNG, JPG or WEBP file.");
}
