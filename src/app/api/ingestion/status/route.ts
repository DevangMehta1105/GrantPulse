import { NextResponse } from "next/server";
import { CATALOG, CATALOG_VERSION } from "@/data/catalog";

/**
 * Honest status of the scheme data layer. There are no live crawlers: the catalog is
 * hand-curated, and users can import their own files. All numbers below are computed
 * from the actual catalog, not hardcoded.
 */
export async function GET() {
  const { schemes, rejected } = CATALOG;
  const verified = schemes.filter(s => s.provenance.lastVerifiedAt !== null).length;
  return NextResponse.json({
    timestamp: new Date().toISOString(),
    catalogVersion: CATALOG_VERSION,
    liveCrawlers: 0,
    note: "Government and CSR portals expose no public scheme APIs, so GrantPulse does not crawl them. Scheme data is a curated catalog plus user-uploaded files.",
    catalog: {
      entries: schemes.length,
      verifiedAgainstSource: verified,
      notYetVerified: schemes.length - verified,
      rejectedByValidation: rejected
    },
    sources: [
      { id: "curated_catalog", name: "Curated catalog", status: "STATIC", entries: schemes.length },
      { id: "uploaded_file", name: "Uploaded CSV / JSON files", status: "AVAILABLE" },
      { id: "live_sandbox", name: "NIC e-invoice sandbox", status: "NOT_CONNECTED" }
    ]
  });
}
