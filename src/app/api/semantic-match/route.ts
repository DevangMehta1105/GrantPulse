import { NextResponse } from "next/server";
import { fetchOrganizationsFromDb, fetchSchemesFromDb } from "@/lib/supabase/service";
import { rankSchemesBySemanticFit } from "@/lib/semantic/matcher";
import { CATALOG } from "@/data/catalog";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { orgId, missionDescription, sector } = body;

    const [orgs, dbSchemes] = await Promise.all([
      fetchOrganizationsFromDb(),
      fetchSchemesFromDb()
    ]);
    // Curated catalog first, then imported schemes not already in it.
    const catalogIds = new Set(CATALOG.schemes.map(s => s.id));
    const schemes = [...CATALOG.schemes, ...dbSchemes.filter(s => !catalogIds.has(s.id))];

    let org = orgs.find(o => o.id === orgId);
    if (!org && missionDescription) {
      org = {
        id: "custom-query-org",
        name: "Applicant Entity",
        entityType: "Private Limited",
        turnoverInr: 0,
        incorporationDate: new Date().toISOString().split("T")[0],
        yearsOfOperation: 1,
        udyamTier: "Micro",
        state: "National",
        sector: sector || "General",
        complianceFlags: {
          hasGstin: false,
          hasPan: false,
          hasUdyam: false,
          has12A: false,
          has80G: false,
          hasNgoDarpan: false,
          hasFcra: false,
          hasCsr1: false
        },
        missionDescription: missionDescription,
        contactEmail: "",
        created_at: new Date().toISOString()
      };
    }
    // Never fall back to some other organisation's profile.
    if (!org && orgId) {
      return NextResponse.json({ success: false, error: `Organisation "${orgId}" not found.` }, { status: 404 });
    }

    if (!org) {
      return NextResponse.json({
        success: true,
        timestamp: new Date().toISOString(),
        organization: null,
        rankedSchemesCount: 0,
        topMatches: [],
        allRankings: []
      });
    }

    const ranked = rankSchemesBySemanticFit(org, schemes);

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      organization: {
        id: org.id,
        name: org.name,
        sector: org.sector,
        missionDescription: org.missionDescription
      },
      rankedSchemesCount: ranked.length,
      topMatches: ranked.slice(0, 5),
      allRankings: ranked
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Semantic matching failed" },
      { status: 500 }
    );
  }
}
