// Deskew: the skew angle is measured from the text lines; the OCR options straighten by it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { estimateSkewDegrees } from "../src/lib/docs/deskew.ts";
import { recognizeOptions } from "../src/lib/docs/ocr-settings.ts";

/** A white page with dark "text lines" (dashes), rotated clockwise by `deg` about the centre. */
function page(deg: number, { ink = 20, paper = 240 } = {}) {
  const w = 600, h = 400;
  const px = new Uint8Array(w * h).fill(paper);
  const a = (deg * Math.PI) / 180, cx = w / 2, cy = h / 2;
  for (let line = 0; line < 12; line++) {
    const y = 60 + line * 25;
    for (let x = 80; x < 520; x++) {
      if (x % 9 > 6) continue; // gaps between "letters"
      for (let t = 0; t < 3; t++) {
        const dx = x - cx, dy = y + t - cy;
        const rx = Math.round(cx + dx * Math.cos(a) - dy * Math.sin(a));
        const ry = Math.round(cy + dx * Math.sin(a) + dy * Math.cos(a));
        if (rx >= 0 && rx < w && ry >= 0 && ry < h) px[ry * w + rx] = ink;
      }
    }
  }
  return { px, w, h };
}

test("deskew: measures the angle of tilted text in both directions", () => {
  for (const deg of [0, 3, -4, 8, -12]) {
    const { px, w, h } = page(deg);
    const got = estimateSkewDegrees(px, w, h);
    assert.ok(Math.abs(got - deg) <= 0.5, `expected about ${deg}°, got ${got}°`);
  }
});

test("deskew: works on faint low-contrast scans and ignores blank pages", () => {
  const { px, w, h } = page(6, { ink: 150, paper: 220 }); // no pixel is darker than 128
  assert.ok(Math.abs(estimateSkewDegrees(px, w, h) - 6) <= 0.5);
  assert.equal(estimateSkewDegrees(new Uint8Array(600 * 400).fill(255), 600, 400), 0);
});

test("deskew: straightens by the opposite angle; tiny tilts are left to Tesseract", () => {
  const o = recognizeOptions(8) as { rotateRadians: number };
  assert.ok(Math.abs(o.rotateRadians + (8 * Math.PI) / 180) < 1e-9);
  assert.deepEqual(recognizeOptions(0.2), { rotateAuto: true });
});
