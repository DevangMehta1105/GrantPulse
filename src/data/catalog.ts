/**
 * GrantPulse curated scheme & CSR catalog.
 *
 * This is a HAND-MAINTAINED list. Nothing here is crawled or fetched live: Indian
 * government and CSR portals publish no public scheme APIs, so entries are typed in
 * from official guidelines and must be checked against `provenance.sourceUrl`.
 *
 * Rules for editing:
 *  - Set `lastVerifiedAt` (ISO date) and `verifiedBy` ONLY after a person has checked
 *    the entry against the official source. Never fill these in speculatively.
 *  - If an amount or deadline is not stated in the source, leave it out (0 / "Not stated").
 *  - Bump CATALOG_VERSION whenever entries change.
 */
import { RawCrawledItem } from "../lib/ingestion/schemas";
import { normalizeRawItem } from "../lib/ingestion/normalizer";
import { Scheme, SchemeProvenance } from "../lib/types";
import { documentKeywords, manualChecks, reviewedAst, type ReviewedRulesFile, type ReviewedScheme } from "../lib/guidelines/review";
import REVIEWED from "./reviewed-rules.json";

export const CATALOG_VERSION = "2026.11-draft";

interface CatalogEntry {
  item: RawCrawledItem;
  provenance: Omit<SchemeProvenance, "catalogVersion">;
}

const UNVERIFIED = { lastVerifiedAt: null } as const;

// CSR Rules 2014, Rule 4(1) & 4(2) (as amended Jan 2021): an implementing agency that is a
// Section 8 company / registered trust / society needs 12A + 80G registration, a track record
// of at least 3 years in similar activities, and CSR-1 registration with MCA.
const CSR_IMPLEMENTING_AGENCY_RULES = {
  operator: "AND",
  description: "CSR implementing-agency requirements (CSR Rules 2014, Rule 4)",
  children: [
    {
      field: "entityType",
      operator: "IN",
      value: ["Trust", "Society", "Section 8"],
      description: "Must be a registered trust, society or Section 8 company"
    },
    {
      field: "complianceFlags.has12A",
      operator: "EQUALS",
      value: true,
      description: "Must hold Section 12A / 12AB registration"
    },
    {
      field: "complianceFlags.has80G",
      operator: "EQUALS",
      value: true,
      description: "Must hold Section 80G registration"
    },
    {
      field: "complianceFlags.hasCsr1",
      operator: "EQUALS",
      value: true,
      description: "Must be registered with MCA via Form CSR-1"
    },
    {
      field: "yearsOfOperation",
      operator: "GTE",
      value: 3,
      description: "At least 3 years of track record in similar activities"
    }
  ]
};

const CSR_DOCS = ["PAN", "REG_12A", "REG_80G", "CSR_1", "AUDITED_FINANCIALS"];
const CSR_NOTE =
  "This is a CSR spending CATEGORY from Schedule VII, not a specific funder's open call. " +
  "Each company sets its own budget, timeline and process. Check the Schedule VII wording and CSR Rule 4 on the MCA site.";

const ENTRIES: CatalogEntry[] = [
  // ------------------------------------------------------------------ Government — MSME
  {
    item: {
      rawId: "myscheme-zed-2026",
      title: "MSME Sustainable (ZED) Certification Scheme",
      ministryOrFunder: "Ministry of Micro, Small and Medium Enterprises",
      description:
        "Subsidy on the cost of Zero Defect Zero Effect (ZED) certification at Bronze, Silver and Gold levels, with a higher subsidy share for micro enterprises.",
      grantTypeStr: "Subsidy",
      maxFundingRaw: 0,
      deadlineRaw: "Rolling",
      documentsRequiredRaw: ["PAN", "GST_CERTIFICATE", "UDYAM_CERTIFICATE"],
      officialLink: "https://zed.msme.gov.in",
      sectorTag: "Manufacturing & Quality",
      criteriaObj: {
        operator: "AND",
        children: [
          {
            field: "complianceFlags.hasUdyam",
            operator: "EQUALS",
            value: true,
            description: "Must hold an active Udyam registration"
          },
          {
            field: "udyamTier",
            operator: "IN",
            value: ["Micro", "Small", "Medium"],
            description: "Must be a Micro, Small or Medium enterprise"
          }
        ]
      }
    },
    provenance: {
      ...UNVERIFIED,
      sourceUrl: "https://zed.msme.gov.in",
      notes:
        "Earlier draft claimed 'up to ₹5 L' and a ₹50 Cr turnover cap; neither was sourced, so both were removed. Confirm current subsidy percentages on the official portal."
    }
  },
  {
    item: {
      rawId: "myscheme-cgtsme-2026",
      title: "Credit Guarantee Scheme for Micro & Small Enterprises (CGTMSE)",
      ministryOrFunder: "Ministry of MSME & SIDBI (via CGTMSE)",
      description:
        "Credit guarantee cover on collateral-free bank loans to micro and small enterprises. This is a guarantee on a loan from a lender, not a grant.",
      grantTypeStr: "Concessional Loan",
      maxFundingRaw: "50000000",
      deadlineRaw: "Rolling",
      documentsRequiredRaw: ["PAN", "GST_CERTIFICATE", "UDYAM_CERTIFICATE", "AUDITED_FINANCIALS"],
      officialLink: "https://www.cgtmse.in",
      sectorTag: "Credit",
      criteriaObj: {
        operator: "AND",
        children: [
          {
            field: "udyamTier",
            operator: "IN",
            value: ["Micro", "Small"],
            description: "Must be a Micro or Small enterprise"
          }
        ]
      }
    },
    provenance: {
      ...UNVERIFIED,
      sourceUrl: "https://www.cgtmse.in",
      notes:
        "Amount is the maximum loan size eligible for guarantee cover (₹5 Cr), not money paid to the applicant. Removed an unsourced turnover rule. Confirm the current limit and coverage percentages."
    }
  },

  // ------------------------------------------------------------------ Government — Startups
  {
    item: {
      rawId: "sisfs-dpiit-2026",
      title: "Startup India Seed Fund Scheme (SISFS)",
      ministryOrFunder: "Department for Promotion of Industry and Internal Trade (DPIIT)",
      description:
        "Grant of up to ₹20 L for proof of concept / prototype, and up to ₹50 L as debt or convertible instruments for market entry, disbursed through selected incubators.",
      grantTypeStr: "Equity-free Grant",
      maxFundingRaw: "2000000",
      deadlineRaw: "Rolling (via incubators)",
      documentsRequiredRaw: ["PAN", "AUDITED_FINANCIALS"],
      officialLink: "https://seedfund.startupindia.gov.in",
      sectorTag: "Startups",
      criteriaObj: {
        operator: "AND",
        children: [
          {
            field: "entityType",
            operator: "IN",
            value: ["Private Limited", "LLP", "Partnership"],
            description: "Must be a Private Limited company, LLP or registered partnership"
          },
          {
            field: "yearsOfOperation",
            operator: "LTE",
            value: 2,
            description: "Incorporated not more than 2 years before applying"
          }
        ]
      }
    },
    provenance: {
      ...UNVERIFIED,
      sourceUrl: "https://seedfund.startupindia.gov.in",
      notes:
        "Also requires DPIIT startup recognition, which the organisation profile does not capture yet, so it is not checked. Removed an unsourced ₹5 Cr turnover rule."
    }
  },
  {
    item: {
      rawId: "birac-big-2026",
      title: "Biotechnology Ignition Grant (BIG)",
      ministryOrFunder: "Biotechnology Industry Research Assistance Council (BIRAC), DBT",
      description:
        "Early-stage grant of up to ₹50 L to establish proof of concept for biotechnology ideas. Calls are announced periodically.",
      grantTypeStr: "Equity-free Grant",
      maxFundingRaw: "5000000",
      deadlineRaw: "Announced per call",
      documentsRequiredRaw: ["PAN"],
      officialLink: "https://birac.nic.in",
      sectorTag: "Biotechnology",
      criteriaObj: {
        operator: "AND",
        children: [
          {
            field: "entityType",
            operator: "IN",
            value: ["Private Limited", "LLP"],
            description: "Applies as an incorporated startup (individual applicants are also allowed but are not modelled here)"
          }
        ]
      }
    },
    provenance: {
      ...UNVERIFIED,
      sourceUrl: "https://birac.nic.in",
      notes:
        "Earlier draft had an invented call number, deadline, GSTIN rule and 5-year age limit; these were removed. Check the current call document for eligibility."
    }
  },

  // ------------------------------------------------------------------ CSR categories (Schedule VII)
  {
    item: {
      rawId: "csr-sch7-health-water",
      title: "CSR: Health, Sanitation & Safe Drinking Water (Schedule VII item i)",
      ministryOrFunder: "Companies with a CSR obligation (Section 135, Companies Act 2013)",
      description:
        "CSR projects on eradicating hunger, poverty and malnutrition, preventive health care, sanitation and safe drinking water.",
      grantTypeStr: "CSR Grant",
      maxFundingRaw: 0,
      deadlineRaw: "Varies by company",
      documentsRequiredRaw: CSR_DOCS,
      officialLink: "https://www.mca.gov.in",
      sectorTag: "Health & WASH",
      criteriaObj: CSR_IMPLEMENTING_AGENCY_RULES
    },
    provenance: { ...UNVERIFIED, sourceUrl: "https://www.mca.gov.in", notes: CSR_NOTE }
  },
  {
    item: {
      rawId: "csr-sch7-education",
      title: "CSR: Education & Livelihood Skills (Schedule VII item ii)",
      ministryOrFunder: "Companies with a CSR obligation (Section 135, Companies Act 2013)",
      description:
        "CSR projects promoting education, special education and employment-enhancing vocational skills.",
      grantTypeStr: "CSR Grant",
      maxFundingRaw: 0,
      deadlineRaw: "Varies by company",
      documentsRequiredRaw: CSR_DOCS,
      officialLink: "https://www.mca.gov.in",
      sectorTag: "Education & Skilling",
      criteriaObj: CSR_IMPLEMENTING_AGENCY_RULES
    },
    provenance: { ...UNVERIFIED, sourceUrl: "https://www.mca.gov.in", notes: CSR_NOTE }
  },
  {
    item: {
      rawId: "csr-sch7-environment",
      title: "CSR: Environmental Sustainability (Schedule VII item iv)",
      ministryOrFunder: "Companies with a CSR obligation (Section 135, Companies Act 2013)",
      description:
        "CSR projects on environmental sustainability, ecological balance, conservation of natural resources and soil, air and water quality.",
      grantTypeStr: "CSR Grant",
      maxFundingRaw: 0,
      deadlineRaw: "Varies by company",
      documentsRequiredRaw: CSR_DOCS,
      officialLink: "https://www.mca.gov.in",
      sectorTag: "Environment",
      criteriaObj: CSR_IMPLEMENTING_AGENCY_RULES
    },
    provenance: { ...UNVERIFIED, sourceUrl: "https://www.mca.gov.in", notes: CSR_NOTE }
  },
  {
    item: {
      rawId: "csr-sch7-rural",
      title: "CSR: Rural Development Projects (Schedule VII item x)",
      ministryOrFunder: "Companies with a CSR obligation (Section 135, Companies Act 2013)",
      description: "CSR projects for rural development, such as rural infrastructure and livelihoods.",
      grantTypeStr: "CSR Grant",
      maxFundingRaw: 0,
      deadlineRaw: "Varies by company",
      documentsRequiredRaw: CSR_DOCS,
      officialLink: "https://www.mca.gov.in",
      sectorTag: "Rural Development",
      criteriaObj: CSR_IMPLEMENTING_AGENCY_RULES
    },
    provenance: { ...UNVERIFIED, sourceUrl: "https://www.mca.gov.in", notes: CSR_NOTE }
  }
];

// ------------------------------------------------------------------ Rules reviewed from guideline PDFs
// Module B: rules extracted from the official PDF and approved on /review are stored in
// reviewed-rules.json. A reviewed scheme that already has a hand-typed entry above replaces that
// entry's rules; any other reviewed scheme becomes a new entry. Keys are PDF ids (data/guidelines/<id>.pdf).
const REVIEWED_REPLACES: Record<string, string[]> = {
  zed: ["myscheme-zed-2026"],
  cgtmse: ["myscheme-cgtsme-2026"],
  sisfs: ["sisfs-dpiit-2026"],
  "birac-big": ["birac-big-2026"],
  "csr-rules-2021": ["csr-sch7-health-water", "csr-sch7-education", "csr-sch7-environment", "csr-sch7-rural"]
};

function rulesProvenance(r: ReviewedScheme): SchemeProvenance["rulesSource"] {
  return { pdf: r.pdf, sourceUrl: r.sourceUrl, method: r.method, reviewedOn: r.reviewedOn, reviewer: r.reviewer, manualChecks: manualChecks(r) };
}

function withReviewedRules(entries: CatalogEntry[], reviewed: ReviewedRulesFile): CatalogEntry[] {
  const out = [...entries];
  for (const r of Object.values(reviewed.schemes)) {
    const ast = reviewedAst(r);
    const checks = manualChecks(r);
    if (!ast && !checks.length) continue; // everything rejected: nothing to show
    const linked = REVIEWED_REPLACES[r.scheme] ?? [];
    const matches = out.filter(e => linked.includes(e.item.rawId ?? ""));
    for (const e of matches) {
      const i = out.indexOf(e);
      out[i] = {
        item: { ...e.item, ...(ast ? { criteriaObj: ast } : {}) },
        provenance: { ...e.provenance, rulesSource: rulesProvenance(r) }
      };
    }
    // A new entry needs at least one machine-checkable rule (never invent one).
    if (matches.length || !ast) continue;
    out.push({
      item: {
        rawId: `pdf-${r.scheme}`,
        title: r.title,
        ministryOrFunder: r.ministry,
        description: "Eligibility rules taken from the official guideline PDF and reviewed by a person. " +
          "Funding amounts and deadlines are not part of this entry; check the official source.",
        grantTypeStr: r.grantType,
        maxFundingRaw: 0,
        deadlineRaw: "Not stated",
        documentsRequiredRaw: documentKeywords(r).join(" "),
        officialLink: r.sourceUrl,
        criteriaObj: ast
      },
      provenance: { ...UNVERIFIED, sourceUrl: r.sourceUrl, rulesSource: rulesProvenance(r) }
    });
  }
  return out;
}

export interface CatalogLoadResult {
  schemes: Scheme[];
  /** Entries that failed validation. Shown on the catalog page — never silently dropped. */
  rejected: { title: string; errors: string[] }[];
}

export function loadCatalog(): CatalogLoadResult {
  const schemes: Scheme[] = [];
  const rejected: CatalogLoadResult["rejected"] = [];
  for (const entry of withReviewedRules(ENTRIES, REVIEWED as ReviewedRulesFile)) {
    const host = entry.item.officialLink ? new URL(entry.item.officialLink).hostname : "catalog";
    const res = normalizeRawItem(entry.item, host, {
      sourceType: "curated",
      dataSource: "curated_catalog",
      provenance: { ...entry.provenance, catalogVersion: CATALOG_VERSION }
    });
    if (res.success && res.scheme) schemes.push(res.scheme);
    else rejected.push({ title: entry.item.title, errors: res.errors || ["Unknown validation error"] });
  }
  return { schemes, rejected };
}

/** Stable across renders; the catalog is static code. */
export const CATALOG = loadCatalog();
