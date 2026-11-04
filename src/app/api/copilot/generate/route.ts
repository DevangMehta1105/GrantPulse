import { NextResponse } from "next/server";
import { fetchOrganizationsFromDb, fetchSchemesFromDb } from "@/lib/supabase/service";
import { synthesizeGrantDossier } from "@/lib/copilot/synthesizer";
import { ProposalTone } from "@/lib/copilot/types";
import { CATALOG } from "@/data/catalog";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { orgId, schemeId, tone = "formal_gov", customNotes = "" } = body;

    const [orgs, dbSchemes] = await Promise.all([
      fetchOrganizationsFromDb(),
      fetchSchemesFromDb()
    ]);
    const schemes = [...CATALOG.schemes, ...dbSchemes];

    // Exact matches only: never draft for a different organisation or scheme than requested.
    const org = orgs.find(o => o.id === orgId);
    const scheme = schemes.find(s => s.id === schemeId);

    if (!org || !scheme) {
      return NextResponse.json(
        { success: false, error: `Not found: ${!org ? `organisation "${orgId}"` : ""}${!org && !scheme ? " and " : ""}${!scheme ? `scheme "${schemeId}"` : ""}.` },
        { status: 404 }
      );
    }

    const dossier = synthesizeGrantDossier(org, scheme, tone as ProposalTone, customNotes);

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      dossier
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to build proposal draft" },
      { status: 500 }
    );
  }
}
