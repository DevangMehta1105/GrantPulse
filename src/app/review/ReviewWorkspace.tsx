"use client";

import React, { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { Check, ExternalLink, Pencil, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { GrantType } from "@/lib/types";
import { PROFILE_FIELDS, isJudgement, validateRule, type ExtractedRule, type RuleOperator } from "@/lib/guidelines/schema";
import { GRANT_TYPES, describeRule, pdfLink, type Decision, type ReviewedItem } from "@/lib/guidelines/review";
import { clearReview, saveReview } from "./actions";
import type { ReviewCandidate } from "./data";

type Draft = { decision: Decision | null; rule: ExtractedRule; original: ExtractedRule };

const INPUT = "w-full h-9 px-2.5 text-[14px] bg-white border border-[var(--rule-strong)] rounded-md text-[var(--ink)] focus:outline-none focus:border-[var(--ink)]";
const JUDGEMENT = "needs_human_judgement";

function initialDrafts(c: ReviewCandidate): Draft[] {
  if (c.reviewed) return c.reviewed.items.map(it => ({ decision: it.decision, rule: it.rule, original: it.original ?? it.rule }));
  return c.rules.map(r => ({ decision: null, rule: r, original: r }));
}

function ruleCode(r: ExtractedRule): string {
  if (isJudgement(r)) return "needs_human_judgement";
  return `${r.field} ${r.operator} ${Array.isArray(r.value) ? `[${r.value.join(", ")}]` : JSON.stringify(r.value)}`;
}

export function ReviewWorkspace({ candidates, canSave }: { candidates: ReviewCandidate[]; canSave: boolean }) {
  const [selected, setSelected] = useState(candidates[0].scheme);
  const candidate = candidates.find(c => c.scheme === selected)!;
  return (
    <div className="grid gap-6 lg:grid-cols-[260px_1fr] items-start">
      <nav aria-label="Schemes to review" className="card p-2 lg:sticky lg:top-24 max-h-[75vh] overflow-y-auto">
        {candidates.map(c => (
          <button
            key={c.scheme}
            type="button"
            onClick={() => setSelected(c.scheme)}
            aria-current={c.scheme === selected ? "true" : undefined}
            className={cn(
              "w-full text-left px-3 py-2 rounded-lg flex items-start justify-between gap-2 cursor-pointer",
              c.scheme === selected ? "bg-[var(--paper-hover)]" : "hover:bg-[var(--paper)]"
            )}
          >
            <span className="text-[13px] font-medium text-[var(--ink)] leading-snug">{c.title}</span>
            {c.reviewed ? <span className="pill pill-ok flex-shrink-0">Done</span>
              : c.inputMode === null ? <span className="pill pill-warn flex-shrink-0" title="Extracted with an older section finder">Old</span>
              : <span className="pill pill-neutral flex-shrink-0 tabular">{c.rules.length}</span>}
          </button>
        ))}
      </nav>
      {/* key: start from fresh state when another scheme is picked */}
      <SchemeReview key={candidate.scheme + (candidate.reviewed?.reviewedOn ?? "")} candidate={candidate} canSave={canSave} />
    </div>
  );
}

function SchemeReview({ candidate: c, canSave }: { candidate: ReviewCandidate; canSave: boolean }) {
  const [drafts, setDrafts] = useState<Draft[]>(() => initialDrafts(c));
  const [editing, setEditing] = useState<number | null>(null);
  const [reviewer, setReviewer] = useState(c.reviewed?.reviewer ?? "");
  const [grantType, setGrantType] = useState<GrantType | "">(c.reviewed?.grantType ?? "");
  const [result, setResult] = useState<{ ok: boolean; text: string[] } | null>(null);
  const [pending, startTransition] = useTransition();

  const undecided = drafts.filter(d => !d.decision).length;
  const kept = drafts.filter(d => d.decision && d.decision !== "rejected");
  const set = (i: number, patch: Partial<Draft>) => { setDrafts(ds => ds.map((d, j) => (j === i ? { ...d, ...patch } : d))); setResult(null); };

  const save = () => startTransition(async () => {
    const items: ReviewedItem[] = drafts.map(d => ({ decision: d.decision!, rule: d.rule, ...(d.decision === "edited" ? { original: d.original } : {}) }));
    const r = await saveReview({ scheme: c.scheme, reviewer, grantType: grantType as GrantType, items });
    setResult(r.ok
      ? { ok: true, text: [`Saved. ${kept.filter(d => !isJudgement(d.rule)).length} rules and ${kept.filter(d => isJudgement(d.rule)).length} manual checks are now in the catalog.`] }
      : { ok: false, text: r.errors });
  });
  const clear = () => startTransition(async () => {
    const r = await clearReview(c.scheme);
    if (!r.ok) setResult({ ok: false, text: r.errors });
  });

  return (
    <section className="space-y-4 min-w-0">
      <div className="card card-pad space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="pill pill-neutral mono">{c.pdf}</span>
          {c.inputMode === null && <span className="pill pill-warn">Extracted with an older section finder: re-run the extraction</span>}
          {c.reviewed && <span className="pill pill-ok">Reviewed {c.reviewed.reviewedOn} by {c.reviewed.reviewer}</span>}
        </div>
        <h2 className="text-[22px] text-[var(--ink)]">{c.title}</h2>
        <p className="text-[14px] text-[var(--ink-soft)]">{c.ministry}</p>
        {c.sourceUrl && (
          <a href={c.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[13px] text-[var(--ink-soft)] underline decoration-[var(--rule-strong)] underline-offset-2">
            Official PDF <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>

      {drafts.length === 0 && (
        <div className="card card-pad text-[14px] text-[var(--ink-soft)]">The extraction found no criteria in this PDF.</div>
      )}

      <ol className="space-y-3">
        {drafts.map((d, i) => (
          <li key={i} className={cn("card overflow-hidden", d.decision === "rejected" && "opacity-60")}>
            <div className="grid md:grid-cols-2">
              <figure className="p-4 bg-[var(--paper)] border-b md:border-b-0 md:border-r border-[var(--rule)]">
                <figcaption className="label mb-1.5 flex items-center justify-between gap-2">
                  <span>Source sentence{d.rule.page ? `, page ${d.rule.page}` : ""}</span>
                  {pdfLink(c.sourceUrl, d.rule.page) && (
                    <a href={pdfLink(c.sourceUrl, d.rule.page)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-normal underline underline-offset-2">
                      Open at page <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </figcaption>
                <blockquote className="font-[family-name:var(--font-serif)] text-[15px] leading-relaxed text-[var(--ink)]">&ldquo;{d.rule.quote}&rdquo;</blockquote>
              </figure>
              <div className="p-4 space-y-3">
                {editing === i ? (
                  <RuleEditor
                    rule={d.rule}
                    onCancel={() => setEditing(null)}
                    onSave={rule => { set(i, { rule, decision: "edited" }); setEditing(null); }}
                  />
                ) : (
                  <>
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        {isJudgement(d.rule) ? <span className="pill pill-warn">Needs a person&apos;s judgement</span> : <span className="pill pill-accent">Rule</span>}
                        {d.decision === "edited" && <span className="pill pill-neutral">Edited</span>}
                      </div>
                      <div className="text-[15px] font-semibold text-[var(--ink)]">{describeRule(d.rule)}</div>
                      <div className="mono text-[12px] text-[var(--ink-muted)] mt-1 break-words">{ruleCode(d.rule)}</div>
                      {d.decision === "edited" && <div className="text-[12px] text-[var(--ink-muted)] mt-1">Extracted as: <span className="mono">{ruleCode(d.original)}</span></div>}
                    </div>
                    <div className="flex flex-wrap gap-2" role="group" aria-label="Decision">
                      <DecisionButton active={d.decision === "approved"} tone="ok" onClick={() => set(i, { decision: "approved", rule: d.original })}>
                        <Check className="w-4 h-4" /> {isJudgement(d.original) ? "Keep as manual check" : "Approve"}
                      </DecisionButton>
                      <DecisionButton active={d.decision === "edited"} tone="neutral" onClick={() => setEditing(i)}>
                        <Pencil className="w-4 h-4" /> Edit
                      </DecisionButton>
                      <DecisionButton active={d.decision === "rejected"} tone="bad" onClick={() => set(i, { decision: "rejected" })}>
                        <X className="w-4 h-4" /> Reject
                      </DecisionButton>
                    </div>
                  </>
                )}
              </div>
            </div>
          </li>
        ))}
      </ol>

      {c.rejected.length > 0 && (
        <details className="card card-pad">
          <summary className="cursor-pointer text-[14px] font-semibold text-[var(--ink)]">
            Removed by the automatic checks ({c.rejected.length})
          </summary>
          <p className="text-[13px] text-[var(--ink-soft)] mt-2">
            These came from the model but failed the format check or the grounding check (the quote is not in the PDF). They never reach the catalog.
          </p>
          <ul className="mt-3 space-y-2">
            {c.rejected.map((r, i) => (
              <li key={i} className="inset p-3 text-[13px]">
                <div className="mono text-[12px] break-words text-[var(--ink-soft)]">{JSON.stringify(r.rule)}</div>
                <div className="text-[var(--stamp)] mt-1">{r.reasons.join("; ")}</div>
              </li>
            ))}
          </ul>
        </details>
      )}

      {drafts.length > 0 && (
        <div className="card card-pad space-y-4 lg:sticky lg:bottom-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="label block mb-1">Reviewer</span>
              <input className={INPUT} value={reviewer} onChange={e => setReviewer(e.target.value)} placeholder="Your name" maxLength={80} />
            </label>
            <label className="block">
              <span className="label block mb-1">Type of support (for a new catalog entry)</span>
              <select className={INPUT} value={grantType} onChange={e => setGrantType(e.target.value as GrantType)}>
                <option value="">Choose…</option>
                {GRANT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[13px] text-[var(--ink-soft)] tabular">
              {undecided ? `${undecided} of ${drafts.length} still to decide` : `All ${drafts.length} decided · ${kept.length} kept`}
            </span>
            <div className="flex gap-2">
              {c.reviewed && <button type="button" className="btn btn-secondary btn-sm" disabled={!canSave || pending} onClick={clear}>Remove review</button>}
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={!canSave || pending || undecided > 0 || !reviewer.trim() || !grantType || editing !== null}
                onClick={save}
              >
                {pending ? "Saving…" : "Save review"}
              </button>
            </div>
          </div>
          {!canSave && <p className="text-[13px] text-[var(--pending)]">Saving works only when the app runs locally (npm run dev): reviews are stored in a file committed to git.</p>}
          {result && (
            <div role="status" className={cn("text-[13px] rounded-md p-3", result.ok ? "bg-[var(--verified-bg)] text-[var(--verified)]" : "bg-[var(--stamp-bg)] text-[var(--stamp)]")}>
              {result.text.map((t, i) => <div key={i}>{t}</div>)}
              {result.ok && <Link href="/schemes" className="underline underline-offset-2">See the catalog</Link>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function DecisionButton({ active, tone, onClick, children }: { active: boolean; tone: "ok" | "neutral" | "bad"; onClick: () => void; children: React.ReactNode }) {
  const activeCls = tone === "ok" ? "bg-[var(--verified-bg)] text-[var(--verified)] border-[var(--verified)]"
    : tone === "bad" ? "bg-[var(--stamp-bg)] text-[var(--stamp)] border-[var(--stamp)]"
    : "bg-[var(--paper-hover)] text-[var(--ink)] border-[var(--ink)]";
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn("inline-flex items-center gap-1.5 h-8 px-3 rounded-md border text-[13px] font-medium cursor-pointer",
        active ? activeCls : "bg-white border-[var(--rule-strong)] text-[var(--ink-soft)] hover:text-[var(--ink)]")}
    >
      {children}
    </button>
  );
}

/** Edits field, operator and value. The quote and page are kept as extracted. */
function RuleEditor({ rule, onSave, onCancel }: { rule: ExtractedRule; onSave: (r: ExtractedRule) => void; onCancel: () => void }) {
  const start = isJudgement(rule) ? { field: JUDGEMENT, operator: "EQUALS" as RuleOperator, value: "" as unknown } : { field: rule.field, operator: rule.operator, value: rule.value as unknown };
  const [field, setField] = useState(start.field);
  const [operator, setOperator] = useState<RuleOperator>(start.operator);
  const [value, setValue] = useState<unknown>(start.value);
  const [description, setDescription] = useState(rule.description ?? "");
  const spec = PROFILE_FIELDS[field];

  const changeField = (f: string) => {
    setField(f);
    const s = PROFILE_FIELDS[f];
    if (!s) return;
    setOperator(s.operators[0]);
    setValue(s.type === "boolean" ? true : s.type === "number" ? 0 : s.type === "enum" ? [] : "");
  };

  const draft: ExtractedRule = useMemo(() => {
    const keep = { quote: rule.quote, ...(rule.page ? { page: rule.page } : {}) };
    if (field === JUDGEMENT) return { needs_human_judgement: true, ...keep, ...(description.trim() ? { description: description.trim() } : {}) };
    let v = value, op = operator;
    if (spec?.type === "enum") { // one value -> EQUALS, several -> IN (gold convention 8)
      const vals = (Array.isArray(v) ? v : [v]).filter(Boolean) as string[];
      op = vals.length === 1 ? "EQUALS" : "IN";
      v = vals.length === 1 ? vals[0] : vals;
    } else if (spec?.type === "text" && op === "IN") {
      v = String(Array.isArray(v) ? v.join(",") : v).split(",").map(s => s.trim()).filter(Boolean);
    } else if (spec?.type === "text" && Array.isArray(v)) {
      v = v.join(", ");
    }
    return { field, operator: op, value: v as string | number | boolean | string[], ...keep };
  }, [field, operator, value, description, spec, rule.quote, rule.page]);
  const errors = validateRule(draft);

  return (
    <div className="space-y-3">
      <label className="block">
        <span className="label block mb-1">Profile field</span>
        <select className={INPUT} value={field} onChange={e => changeField(e.target.value)}>
          <option value={JUDGEMENT}>Needs a person&apos;s judgement (not a rule)</option>
          {Object.entries(PROFILE_FIELDS).map(([f, s]) => <option key={f} value={f}>{f}: {s.meaning}</option>)}
        </select>
      </label>

      {field === JUDGEMENT ? (
        <label className="block">
          <span className="label block mb-1">What a person should check (optional)</span>
          <input className={INPUT} value={description} onChange={e => setDescription(e.target.value)} />
        </label>
      ) : spec?.type === "enum" ? (
        <fieldset>
          <legend className="label mb-1">Allowed values</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {spec.values!.map(v => {
              const vals = (Array.isArray(value) ? value : [value]) as string[];
              return (
                <label key={v} className="inline-flex items-center gap-1.5 text-[14px]">
                  <input type="checkbox" checked={vals.includes(v)} onChange={e => setValue(e.target.checked ? [...vals.filter(Boolean), v] : vals.filter(x => x !== v))} />
                  {v}
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : (
        <div className="grid grid-cols-[110px_1fr] gap-2">
          <label className="block">
            <span className="label block mb-1">Operator</span>
            <select className={INPUT} value={operator} onChange={e => setOperator(e.target.value as RuleOperator)} disabled={spec?.operators.length === 1}>
              {spec?.operators.map(o => <option key={o} value={o}>{o}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="label block mb-1">Value{spec?.type === "text" && operator === "IN" ? " (comma-separated)" : ""}</span>
            {spec?.type === "boolean" ? (
              <select className={INPUT} value={String(value)} onChange={e => setValue(e.target.value === "true")}>
                <option value="true">true</option><option value="false">false</option>
              </select>
            ) : spec?.type === "number" ? (
              <input className={INPUT} type="number" min={0} value={Number(value)} onChange={e => setValue(e.target.valueAsNumber)} />
            ) : (
              <input className={INPUT} value={Array.isArray(value) ? value.join(", ") : String(value ?? "")} onChange={e => setValue(e.target.value)} />
            )}
          </label>
        </div>
      )}

      <div className="text-[13px] text-[var(--ink-soft)]">Result: <span className="font-semibold text-[var(--ink)]">{describeRule(draft)}</span></div>
      {errors.length > 0 && <div className="text-[13px] text-[var(--stamp)]">{errors.join("; ")}</div>}
      <div className="flex gap-2">
        <button type="button" className="btn btn-primary btn-sm" disabled={errors.length > 0} onClick={() => onSave(draft)}>Use edited rule</button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onCancel}>Cancel</button>
      </div>
      <p className="text-[12px] text-[var(--ink-muted)]">The source sentence can&apos;t be changed: it is what ties the rule to the PDF.</p>
    </div>
  );
}
