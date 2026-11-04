import { NextResponse } from "next/server";
import { CATALOG, CATALOG_VERSION } from "@/data/catalog";

/** Returns the curated catalog. User-imported schemes live in Supabase and are loaded client-side. */
export async function GET() {
  return NextResponse.json({
    success: true,
    catalogVersion: CATALOG_VERSION,
    total: CATALOG.schemes.length,
    data: CATALOG.schemes
  });
}

/** Creating schemes over this endpoint is not implemented. Say so instead of pretending. */
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error: "Not implemented. Add catalog entries in src/data/catalog.ts, or import a file via POST /api/ingestion/import."
    },
    { status: 501 }
  );
}
