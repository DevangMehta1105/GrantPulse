import React from "react";
import { ExternalLink } from "lucide-react";
import type { RuleSource, SchemeProvenance } from "@/lib/types";
import { cn } from "@/lib/utils";

const pageLink = (url: string | undefined, page?: number) => (url ? (page ? `${url}#page=${page}` : url) : undefined);

/** The sentence in the official PDF that a rule was extracted from, with a link to that page. */
export function RuleSourceQuote({ source, className }: { source: RuleSource; className?: string }) {
  const href = pageLink(source.sourceUrl, source.page);
  return (
    <figure className={cn("mt-2 border-l-2 border-[var(--rule-strong)] pl-3", className)}>
      <blockquote className="font-[family-name:var(--font-serif)] text-[14px] leading-relaxed text-[var(--ink-soft)]">
        &ldquo;{source.quote}&rdquo;
      </blockquote>
      <figcaption className="text-[12px] text-[var(--ink-muted)] mt-1 flex flex-wrap items-center gap-x-2">
        <span>
          Guideline PDF{source.page ? `, page ${source.page}` : ""} · {source.review === "edited" ? "edited" : "approved"} in review {source.reviewedOn}
        </span>
        {href && (
          <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2">
            Open <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </figcaption>
    </figure>
  );
}

/** Criteria from the PDF that a machine can't check: listed for the applicant, never scored. */
export function ManualChecks({ rulesSource }: { rulesSource: NonNullable<SchemeProvenance["rulesSource"]> }) {
  if (!rulesSource.manualChecks.length) return null;
  return (
    <div className="space-y-2">
      <h3 className="text-[16px] font-semibold text-[var(--ink)]">Also required (checked by a person, not scored)</h3>
      <ul className="space-y-2">
        {rulesSource.manualChecks.map((m, i) => (
          <li key={i} className="p-4 rounded-lg border border-dashed border-[var(--rule-strong)] bg-[var(--paper)]">
            {m.description && <div className="text-[14px] font-medium text-[var(--ink)]">{m.description}</div>}
            <RuleSourceQuote source={{ quote: m.quote, page: m.page, pdf: rulesSource.pdf, sourceUrl: rulesSource.sourceUrl, review: "approved", reviewedOn: rulesSource.reviewedOn }} className={m.description ? undefined : "mt-0"} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One line saying the rules came from the PDF, when they did. */
export function RulesSourceLine({ rulesSource }: { rulesSource?: SchemeProvenance["rulesSource"] }) {
  if (!rulesSource) return null;
  return (
    <span className="pill pill-neutral" title={`Extracted from ${rulesSource.pdf} (${rulesSource.method}) and reviewed by ${rulesSource.reviewer} on ${rulesSource.reviewedOn}`}>
      Rules extracted from PDF · reviewed
    </span>
  );
}
