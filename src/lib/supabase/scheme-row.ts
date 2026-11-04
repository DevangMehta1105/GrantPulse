import { Scheme } from "../types";

/**
 * Single mapping between the Scheme type and the `schemes` table, shared by the
 * browser service and server routes so every write labels its source the same way.
 *
 * `source_type` is stored truthfully ('curated' | 'manual' | 'csv' | 'legacy_fixture'). This needs the
 * migration in supabase/migrations/20261104_honest_source_type.sql to have been run.
 */
export function schemeToDbRow(s: Scheme) {
  return {
    id: s.id,
    source_type: s.sourceType === "scraped" ? "legacy_fixture" : s.sourceType,
    source_portal: s.sourcePortal || "Not stated",
    title: s.title,
    ministry_or_funder: s.ministryOrFunder,
    description: s.description,
    grant_type: s.grantType,
    max_funding_amount: Number(s.maxFundingAmount) || 0,
    min_funding_amount: s.minFundingAmount ? Number(s.minFundingAmount) : null,
    subsidy_percentage: s.subsidyPercentage ? Number(s.subsidyPercentage) : null,
    deadline: s.deadline || "Not stated",
    sector: s.sector || [],
    official_portal_url: s.officialPortalUrl || null,
    eligibility_ast: s.eligibilityAst,
    required_documents: s.requiredDocuments || [],
    tags: s.tags || [],
    created_at: s.created_at || new Date().toISOString()
  };
}

export const LEGACY_FIXTURE_NOTE =
  "Legacy entry from the old hand-written fixture data (it was never crawled live). " +
  "Its amounts, deadlines and links may be invented. Do not rely on it.";

/** Shape of a `schemes` table row as returned by Supabase. */
export interface SchemeDbRow {
  id: string;
  source_type: string;
  source_portal: string;
  title: string;
  ministry_or_funder: string;
  description: string;
  grant_type: Scheme["grantType"];
  max_funding_amount: number | string | null;
  min_funding_amount: number | string | null;
  subsidy_percentage: number | string | null;
  deadline: string;
  sector: string[] | null;
  official_portal_url: string | null;
  eligibility_ast: Scheme["eligibilityAst"];
  required_documents: Scheme["requiredDocuments"] | null;
  tags: string[] | null;
  created_at: string;
}

/** Maps a DB row back to a Scheme, deriving the provenance label from source_type. */
export function dbRowToScheme(row: SchemeDbRow): Scheme {
  const isLegacy = row.source_type === "scraped" || row.source_type === "legacy_fixture";
  const sourceType = (isLegacy ? "scraped" : row.source_type) as Scheme["sourceType"];
  const isUpload = sourceType === "csv";
  return {
    id: row.id,
    sourceType,
    sourcePortal: row.source_portal,
    dataSource: isLegacy ? "synthetic_demo" : isUpload ? "uploaded_file" : "curated_catalog",
    provenance: {
      sourceUrl: row.official_portal_url || undefined,
      lastVerifiedAt: null,
      notes: isLegacy
        ? LEGACY_FIXTURE_NOTE
        : isUpload
        ? "Imported from a file supplied by a user. Not checked by GrantPulse."
        : "Catalog entry no longer in the current catalog version."
    },
    title: row.title,
    ministryOrFunder: row.ministry_or_funder,
    description: row.description,
    grantType: row.grant_type,
    maxFundingAmount: Number(row.max_funding_amount) || 0,
    minFundingAmount: row.min_funding_amount ? Number(row.min_funding_amount) : undefined,
    subsidyPercentage: row.subsidy_percentage ? Number(row.subsidy_percentage) : undefined,
    deadline: row.deadline,
    sector: row.sector || [],
    officialPortalUrl: row.official_portal_url || undefined,
    eligibilityAst: row.eligibility_ast,
    requiredDocuments: row.required_documents || [],
    tags: row.tags || [],
    created_at: row.created_at
  };
}
