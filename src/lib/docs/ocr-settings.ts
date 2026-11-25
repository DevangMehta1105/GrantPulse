/**
 * Tesseract settings shared by the app (read-file.ts) and the module A evaluation
 * (scripts/eval-docs.ts), so the evaluation measures exactly what the app does.
 *
 * Deskew: phone photos are rarely level. The skew is measured with estimateSkewDegrees
 * (deskew.ts) and the image is straightened by that angle before reading. Below 0.5 degrees,
 * Tesseract's own detection (rotateAuto) handles the small remaining tilt. rotateAuto alone was
 * not enough: it reported 0 degrees on 8-degree images, which then could not be read.
 */
import { estimateSkewDegrees } from "./deskew.ts";

export const MIN_SKEW_TO_CORRECT = 0.5;

/** Options for worker.recognize, given the measured skew in degrees. */
export function recognizeOptions(skewDegrees: number): { rotateRadians: number } | { rotateAuto: true } {
  return Math.abs(skewDegrees) >= MIN_SKEW_TO_CORRECT
    ? { rotateRadians: (-skewDegrees * Math.PI) / 180 }
    : { rotateAuto: true };
}

/** Measures the skew of a grayscale or RGBA pixel buffer and returns the recognize options. */
export function deskewOptions(pixels: ArrayLike<number>, width: number, height: number, channels: number) {
  return recognizeOptions(estimateSkewDegrees(pixels, width, height, channels));
}
