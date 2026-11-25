import { connection } from "next/server";
import { PageHeader, EmptyState } from "@/components/ui/PageHeader";
import { loadCandidates } from "./data";
import { ReviewWorkspace } from "./ReviewWorkspace";

export const metadata = { title: "Review extracted rules · GrantPulse" };

export default async function ReviewPage() {
  await connection(); // read the files on every request, not once at build time
  const candidates = loadCandidates();
  const reviewedCount = candidates.filter(c => c.reviewed).length;

  return (
    <div className="page">
      <PageHeader
        eyebrow="Module B · human review"
        title="Review extracted rules"
        lede={
          <>
            Each rule below was extracted from an official guideline PDF and passed the format and grounding checks.
            Read the source sentence, then approve, edit or reject the rule. Only approved rules reach the scheme catalog.
          </>
        }
        actions={<span className="pill pill-neutral tabular">{reviewedCount} of {candidates.length} schemes reviewed</span>}
      />
      {candidates.length ? (
        <ReviewWorkspace candidates={candidates} canSave={process.env.NODE_ENV !== "production"} />
      ) : (
        <EmptyState title="Nothing to review yet">
          Run <span className="mono">npm run guidelines -- extract</span> first. This screen reads
          data/guidelines/extracted/, which exists only in a local copy of the project.
        </EmptyState>
      )}
    </div>
  );
}
