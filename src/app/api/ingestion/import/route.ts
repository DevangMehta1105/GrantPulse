import { NextResponse } from "next/server";
import { processBulkSchemeImport } from "@/lib/ingestion/csv-importer";
import { getServerSupabase } from "@/lib/supabase/server";
import { schemeToDbRow } from "@/lib/supabase/scheme-row";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { content, format = "csv" } = body;

    if (!content || typeof content !== "string") {
      return NextResponse.json(
        { success: false, error: "File content string is required in payload." },
        { status: 400 }
      );
    }

    const result = processBulkSchemeImport(content, format as "csv" | "json");

    // Persist valid imported schemes. Report DB failures instead of hiding them.
    let persistence: { attempted: boolean; ok: boolean; error?: string } = { attempted: false, ok: false };
    if (result.validSchemes && result.validSchemes.length > 0) {
      const supabase = getServerSupabase();
      if (supabase) {
        persistence.attempted = true;
        const { error: upsertErr } = await supabase
          .from("schemes")
          .upsert(result.validSchemes.map(schemeToDbRow), { onConflict: "id" });
        persistence = upsertErr
          ? { attempted: true, ok: false, error: upsertErr.message }
          : { attempted: true, ok: true };
      }
    }

    return NextResponse.json({ ...result, persistence });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, error: (error instanceof Error && error.message) || "Failed to process import payload" },
      { status: 500 }
    );
  }
}
