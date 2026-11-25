"use server";

import { writeFileSync } from "node:fs";
import { revalidatePath } from "next/cache";
import { GRANT_TYPES, validateReview, type ReviewedItem, type ReviewedScheme } from "@/lib/guidelines/review";
import type { GrantType } from "@/lib/types";
import { loadCandidates, loadPages, loadReviewed, REVIEWED_FILE, REVIEW_METHOD } from "./data";

export type SaveResult = { ok: true } | { ok: false; errors: string[] };

/**
 * Saving writes src/data/reviewed-rules.json, which is committed to git with the code. That only
 * works on a developer's machine (`npm run dev`): a deployed server has a read-only file system,
 * and this way nobody can change the catalog through the public site.
 */
function localOnly(): SaveResult | null {
  return process.env.NODE_ENV === "production"
    ? { ok: false, errors: ["Reviews can only be saved when the app runs locally (npm run dev). The reviewed rules are a file committed to git."] }
    : null;
}

function write(file: ReturnType<typeof loadReviewed>) {
  writeFileSync(REVIEWED_FILE, JSON.stringify(file, null, 2) + "\n");
  revalidatePath("/review");
  revalidatePath("/schemes", "layout");
}

export async function saveReview(input: { scheme: string; reviewer: string; grantType: GrantType; items: ReviewedItem[] }): Promise<SaveResult> {
  const blocked = localOnly();
  if (blocked) return blocked;

  // Never trust the browser: scheme metadata comes from sources.csv, quotes are checked again.
  const candidate = loadCandidates().find(c => c.scheme === input.scheme);
  if (!candidate) return { ok: false, errors: [`Unknown scheme "${input.scheme}"`] };
  const pages = loadPages(input.scheme);
  if (!pages) return { ok: false, errors: [`No page text for ${input.scheme}; run the extraction first.`] };

  const errors: string[] = [];
  if (!input.reviewer?.trim()) errors.push("Enter the reviewer's name.");
  if (!GRANT_TYPES.includes(input.grantType)) errors.push("Choose the type of support.");
  if (!Array.isArray(input.items) || !input.items.length) errors.push("Nothing to save.");
  else errors.push(...validateReview(input.items, pages));
  if (errors.length) return { ok: false, errors };

  const entry: ReviewedScheme = {
    scheme: candidate.scheme,
    title: candidate.title,
    ministry: candidate.ministry,
    pdf: candidate.pdf,
    ...(candidate.sourceUrl ? { sourceUrl: candidate.sourceUrl } : {}),
    grantType: input.grantType,
    method: REVIEW_METHOD,
    reviewedOn: new Date().toISOString().slice(0, 10),
    reviewer: input.reviewer.trim().slice(0, 80),
    items: input.items.map(it => ({
      decision: it.decision,
      rule: it.rule,
      ...(it.decision === "edited" && it.original ? { original: it.original } : {})
    }))
  };
  const file = loadReviewed();
  file.schemes[entry.scheme] = entry;
  write(file);
  return { ok: true };
}

/** Removes a scheme's review, so its rules leave the catalog until reviewed again. */
export async function clearReview(scheme: string): Promise<SaveResult> {
  const blocked = localOnly();
  if (blocked) return blocked;
  const file = loadReviewed();
  if (!file.schemes[scheme]) return { ok: true };
  delete file.schemes[scheme];
  write(file);
  return { ok: true };
}
