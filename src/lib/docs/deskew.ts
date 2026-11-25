/**
 * Skew estimation for OCR (projection-profile method). Tesseract's own angle detection
 * (rotateAuto) handles small tilts but reported 0 degrees on 8-degree photos, which then could not
 * be read at all. This finds the angle itself:
 *
 *   1. take the dark pixels (text) of a grayscale image;
 *   2. for each candidate angle, rotate their coordinates and count them per pixel row;
 *   3. the angle at which the text lines up best gives the sharpest row profile
 *      (largest sum of squared row counts).
 *
 * Pure arithmetic, no imports: runs in the browser (canvas pixels) and in Node (sharp pixels).
 */

export const MAX_SKEW_DEGREES = 15;
const STEP_DEGREES = 0.25;
const MAX_POINTS = 30_000;

/**
 * Returns the angle (degrees) the content is rotated by, clockwise positive in image coordinates
 * (y down). Rotate the image by the negative of this to straighten it. 0 if there is no text.
 *
 * @param pixels  image data, `channels` values per pixel; only the first channel is read
 */
export function estimateSkewDegrees(pixels: ArrayLike<number>, width: number, height: number, channels = 1): number {
  // 1. Dark pixels, subsampled to bound the work. The cut-off sits halfway between the image's
  //    dark and light tones (2nd and 98th percentiles), so faint, low-contrast scans work too.
  const xs: number[] = [];
  const ys: number[] = [];
  const total = width * height;
  const hist = new Uint32Array(256);
  for (let i = 0; i < total; i++) hist[pixels[i * channels] | 0]++;
  const percentile = (p: number) => {
    let acc = 0;
    for (let v = 0; v < 256; v++) if ((acc += hist[v]) >= p * total) return v;
    return 255;
  };
  const lo = percentile(0.02);
  const hi = percentile(0.98);
  if (hi - lo < 30) return 0; // blank or nearly uniform: nothing to align
  const cut = (lo + hi) / 2;
  let dark = 0;
  for (let v = 0; v < cut; v++) dark += hist[v];
  if (dark < 50) return 0;
  const stride = Math.max(1, Math.ceil(dark / MAX_POINTS));
  let seen = 0;
  for (let i = 0; i < total; i++) {
    if (pixels[i * channels] >= cut) continue;
    if (seen++ % stride) continue;
    xs.push(i % width);
    ys.push(Math.floor(i / width));
  }

  // 2-3. Sharpest row profile over the candidate angles.
  const diag = Math.ceil(Math.hypot(width, height));
  const bins = new Float64Array(2 * diag + 1);
  let best = 0;
  let bestScore = -1;
  for (let deg = -MAX_SKEW_DEGREES; deg <= MAX_SKEW_DEGREES + 1e-9; deg += STEP_DEGREES) {
    const a = (deg * Math.PI) / 180;
    const sin = Math.sin(a);
    const cos = Math.cos(a);
    bins.fill(0);
    // Row of each point after rotating the content back by `deg`.
    for (let k = 0; k < xs.length; k++) bins[Math.round(ys[k] * cos - xs[k] * sin) + diag]++;
    let score = 0;
    for (let b = 0; b < bins.length; b++) score += bins[b] * bins[b];
    // Prefer the smaller angle on ties, so a straight page stays at 0.
    if (score > bestScore * (1 + 1e-9) || (Math.abs(score - bestScore) <= bestScore * 1e-9 && Math.abs(deg) < Math.abs(best))) {
      bestScore = score;
      best = deg;
    }
  }
  return Math.round(best * 100) / 100;
}
