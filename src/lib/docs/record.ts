/**
 * Turns a document analysis into the record the app saves. Used for uploads (AppContext) and for
 * the synthetic demo data (src/lib/demo.ts), so both are stored exactly the same way.
 */
import type { UserDocument } from "../types.ts";
import type { DocAnalysis } from "./analyze.ts";
import { problemsOf } from "./recheck.ts";

export function buildAnalyzedDocument(input: {
  id: string;
  orgId: string;
  docType: UserDocument["docType"];
  fileName: string;
  fileSize: number;
  textSource?: UserDocument["textSource"];
  rawText: string;
  analysis: DocAnalysis;
  ocrConfidence?: number;
  now?: Date;
}): UserDocument {
  const { analysis: a } = input;
  const now = (input.now ?? new Date()).toISOString();
  const usable = a.status === "valid" || a.status === "expiring";
  return {
    id: input.id,
    orgId: input.orgId,
    docType: input.docType,
    fileName: input.fileName,
    fileSize: input.fileSize,
    // The file itself is not uploaded to storage; only the checked metadata is kept.
    fileUrl: "",
    uploadedAt: now,
    verificationStatus: usable ? "VERIFIED" : "FAILED",
    textSource: input.textSource,
    ocrExtractedData: {
      extractedId: a.fields.id,
      extractedName: a.fields.name,
      expiryDate: a.fields.validity?.expiresOn,
      validity: a.fields.validity,
      ...(a.fields.cin ? { cin: a.fields.cin } : {}),
      rawTextSnippet: input.rawText.slice(0, 1500),
      confidenceScore: usable ? 100 : 0,
      checks: a.checks,
      docStatus: a.status,
      ...(input.ocrConfidence !== undefined ? { ocrConfidence: input.ocrConfidence } : {})
    },
    validationErrors: problemsOf(a.checks),
    verifiedAt: usable ? now : undefined
  };
}
