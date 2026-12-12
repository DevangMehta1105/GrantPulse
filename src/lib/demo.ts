/**
 * Two SYNTHETIC demo organisations for presentations, each with documents that go through the real
 * checking pipeline (sample text -> analyzeDocument -> stored record), in upload order so the
 * cross-checks run. Demo records have ids starting with "demo-": they stay in the browser and are
 * never written to the database (see src/lib/supabase/service.ts).
 *
 *  - Asha Vidya Trust (NGO): the profile says it holds 80G, but the uploaded 80G order has expired,
 *    so the CSR "must hold 80G" rule fails and readiness says why.
 *  - Sunrise Precision Components (MSME): the GST certificate carries another organisation's PAN,
 *    so it is a mismatch and the GST rule rests only on the profile.
 *  - GreenTrace Carbon Foundation (NGO): carbon-footprinting Section 8 NGO with PAN and 12A verified,
 *    an expired 80G order, and CSR-1 + Audited Financials still left to upload.
 */
import type { Organization, UserDocument } from "./types.ts";
import { analyzeDocument, type CheckedDocType, type OtherDocs } from "./docs/analyze.ts";
import { makeSampleText, type SampleVariant } from "./docs/samples.ts";
import { buildAnalyzedDocument } from "./docs/record.ts";

export const DEMO_PREFIX = "demo-";
export const isDemoId = (id: string | undefined) => !!id && id.startsWith(DEMO_PREFIX);

interface DemoSpec {
  org: Omit<Organization, "created_at">;
  docs: { type: CheckedDocType; variant: SampleVariant }[];
}

const flags = (on: Partial<Organization["complianceFlags"]>): Organization["complianceFlags"] => ({
  hasGstin: false, hasPan: false, hasUdyam: false, has12A: false, has80G: false,
  hasNgoDarpan: false, hasFcra: false, hasCsr1: false, ...on
});

export const DEMO_SPECS: DemoSpec[] = [
  {
    org: {
      id: "demo-asha-vidya-trust",
      name: "Asha Vidya Trust",
      entityType: "Trust",
      turnoverInr: 4_500_000,
      incorporationDate: "2018-06-01",
      yearsOfOperation: 8,
      udyamTier: "None",
      state: "Maharashtra",
      sector: "Education",
      complianceFlags: flags({ hasPan: true, has12A: true, has80G: true, hasCsr1: true, hasNgoDarpan: true }),
      missionDescription: "SYNTHETIC DEMO. Runs after-school learning centres for children in Pune district.",
      contactEmail: "demo@example.invalid"
    },
    docs: [
      { type: "PAN_CARD", variant: "valid" },
      { type: "12A_REGISTRATION", variant: "valid" },
      { type: "80G_REGISTRATION", variant: "expired" },
      { type: "CSR1_CERTIFICATE", variant: "valid" }
    ]
  },
  {
    org: {
      id: "demo-sunrise-precision",
      name: "Sunrise Precision Components Pvt Ltd",
      entityType: "Private Limited",
      turnoverInr: 80_000_000,
      incorporationDate: "2020-04-01",
      yearsOfOperation: 6,
      udyamTier: "Small",
      state: "Gujarat",
      sector: "Manufacturing",
      complianceFlags: flags({ hasPan: true, hasGstin: true, hasUdyam: true }),
      missionDescription: "SYNTHETIC DEMO. Machines precision parts for pumps and valves in Rajkot.",
      contactEmail: "demo@example.invalid"
    },
    docs: [
      { type: "PAN_CARD", variant: "valid" },
      { type: "UDYAM_CERTIFICATE", variant: "valid" },
      { type: "GSTIN_CERTIFICATE", variant: "wrong_pan" }
    ]
  },
  {
    org: {
      id: "demo-greentrace-carbon",
      name: "GreenTrace Carbon Foundation",
      entityType: "Section 8",
      turnoverInr: 3_500_000,
      incorporationDate: "2022-05-01",
      yearsOfOperation: 4,
      udyamTier: "None",
      state: "Maharashtra",
      sector: "Renewable Energy & Sustainability",
      complianceFlags: flags({ hasPan: true, has12A: true, has80G: true, hasCsr1: true }),
      missionDescription:
        "SYNTHETIC DEMO. Conducts baseline carbon footprinting and GHG reduction audits for rural clusters and MSMEs.",
      contactEmail: "demo@example.invalid"
    },
    docs: [
      { type: "PAN_CARD", variant: "valid" },
      { type: "12A_REGISTRATION", variant: "valid" },
      { type: "80G_REGISTRATION", variant: "expired" }
    ]
  }
];

/** Builds the demo organisations and their checked documents. */
export function buildDemoData(today: Date = new Date()): { orgs: Organization[]; docs: UserDocument[] } {
  const orgs: Organization[] = [];
  const docs: UserDocument[] = [];
  for (const spec of DEMO_SPECS) {
    orgs.push({ ...spec.org, created_at: today.toISOString() });
    const ctx = { name: spec.org.name, entityType: spec.org.entityType, state: spec.org.state };
    const others: OtherDocs = {};
    for (const { type, variant } of spec.docs) {
      const text = makeSampleText(type, ctx, variant, today);
      const analysis = analyzeDocument(text, ctx, { ...others }, type, today);
      if (type === "PAN_CARD") others.pan = analysis.fields.id;
      if (type === "GSTIN_CERTIFICATE") others.gstin = analysis.fields.id;
      docs.push(buildAnalyzedDocument({
        id: `${spec.org.id}-${type.toLowerCase()}`,
        orgId: spec.org.id,
        docType: type,
        fileName: `SAMPLE_${type}_${variant}.txt`,
        fileSize: text.length,
        textSource: "synthetic_demo",
        rawText: text,
        analysis,
        now: today
      }));
    }
  }
  return { orgs, docs };
}
