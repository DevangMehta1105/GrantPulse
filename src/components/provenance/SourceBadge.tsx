import React from "react";
import { ExternalLink } from "lucide-react";
import { DataSource, Scheme } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";

const SOURCE_LABELS: Record<DataSource, { label: string; className: string; title: string }> = {
  curated_catalog: {
    label: "Curated catalog",
    className: "pill-neutral",
    title: "Hand-entered from official guidelines. Not fetched live."
  },
  uploaded_file: {
    label: "Uploaded file",
    className: "pill-neutral",
    title: "Imported from a file a user supplied. Not checked by GrantPulse."
  },
  live_sandbox: {
    label: "Live sandbox",
    className: "pill-ok",
    title: "Returned by a government sandbox API (test data only)."
  },
  synthetic_demo: {
    label: "Synthetic demo",
    className: "pill-warn",
    title: "Made-up data for demonstration and testing. Not real."
  }
};

/** Pill naming where a record came from. Required on every record shown to users. */
export function SourceBadge({ source, className }: { source: DataSource; className?: string }) {
  const meta = SOURCE_LABELS[source] ?? SOURCE_LABELS.synthetic_demo;
  return (
    <span title={meta.title} className={cn("pill", meta.className, className)}>
      {meta.label}
    </span>
  );
}

/** Verification status with a link to the official source. Says plainly when an entry was never verified. */
export function VerificationLine({ scheme, className }: { scheme: Scheme; className?: string }) {
  const p = scheme.provenance;
  if (!p) return null;
  const url = p.sourceUrl || scheme.officialPortalUrl;
  return (
    <div className={cn("text-[13px] text-[var(--ink-soft)] flex flex-wrap items-center gap-x-3 gap-y-1", className)}>
      {p.lastVerifiedAt ? (
        <span className="inline-flex items-center gap-1.5 text-[var(--verified)] font-medium">
          <span className="w-1.5 h-1.5 rounded-full bg-current" />
          Verified {formatDate(p.lastVerifiedAt)}
          {p.verifiedBy ? ` by ${p.verifiedBy}` : ""}
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 text-[var(--pending)] font-medium" title="Not yet checked against the official source">
          <span className="w-1.5 h-1.5 rounded-full bg-current" />
          Not yet verified
        </span>
      )}
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[var(--ink-soft)] hover:text-[var(--ink)] underline decoration-[var(--rule-strong)] underline-offset-2"
        >
          Official source <ExternalLink className="w-3 h-3" />
        </a>
      )}
    </div>
  );
}
