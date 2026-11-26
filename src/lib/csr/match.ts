/**
 * Module C, step 2: rank companies as likely CSR funders for an NGO, with a reason per signal.
 *
 * The NGO gives the causes it works on, the states it works in and (optionally) the amount it
 * is seeking. Each company is scored on four signals, each 0..1, from its past CSR projects:
 *   focus        share of its CSR spend that went to these causes
 *   location     share of that cause spend made in these states ("All India" projects count half)
 *   consistency  share of the years in which it funded these causes in these states
 *   scale        how much it spends a year on these causes in these states (log scale, ₹10 cr = 1)
 *   size         (only if an amount is given) how close its typical project is to that amount
 * The fit score is their plain average. The weights are equal on purpose: they were fixed before
 * the evaluation was run, not tuned on it.
 *
 * Government funds (PM Relief Fund etc.) and "Not Mentioned" sectors are never matched, but
 * they count in a company's total, so a company that mostly pays into funds scores low on focus.
 */
import { ALL_INDIA, GOVT_FUND, UNKNOWN_CAUSE, causeLabel } from "./causes.ts";
import type { CsrData } from "./import.ts";

export interface MatchQuery {
  causes: string[];
  states: string[];
  /** Amount the NGO is seeking, ₹ lakh. */
  askLakh?: number;
  /** Financial years to learn from (default: all in the data). The evaluation passes the training years. */
  years?: string[];
}

export type SignalId = "focus" | "location" | "consistency" | "scale" | "size";

export interface Signal {
  id: SignalId;
  label: string;
  score: number;
  reason: string;
}

export interface FunderMatch {
  cin: string;
  name: string;
  score: number;
  signals: Signal[];
  /** ₹ lakh over the years used: on these causes in these states (All India counted in full). */
  matchedSpendLakh: number;
  /** ₹ lakh on these causes in these states only (no All India): the "past spend" baseline of the evaluation. */
  localSpendLakh: number;
  totalSpendLakh: number;
  lastYear?: string;
}

const ALL_INDIA_WEIGHT = 0.5;
const SCALE_FULL_LAKH = 1000; // ₹10 crore a year scores 1

export const SIGNAL_LABELS: Record<SignalId, string> = {
  focus: "Cause focus",
  location: "Works in your states",
  consistency: "Track record",
  scale: "Scale",
  size: "Project size",
};

/** ₹ lakh → "₹12 lakh" / "₹3.4 cr". */
export function formatLakh(lakh: number): string {
  if (lakh >= 100) {
    const cr = lakh / 100;
    return `₹${cr.toLocaleString("en-IN", { maximumFractionDigits: cr >= 100 ? 0 : 1 })} cr`;
  }
  return `₹${lakh.toLocaleString("en-IN", { maximumFractionDigits: lakh >= 10 ? 0 : 1 })} lakh`;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const list = (xs: string[]) => (xs.length <= 2 ? xs.join(" and ") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

interface Acc {
  total: number;
  matchable: number;
  cause: number;
  inState: number;
  allIndia: number;
  causeProjects: number;
  yearsInPlace: Set<number>;
  lastCauseYear: number;
}

export function rankFunders(data: CsrData, q: MatchQuery): FunderMatch[] {
  const causeIx = new Set(q.causes.map((c) => data.causes.indexOf(c)).filter((i) => i >= 0));
  const stateIx = new Set(q.states.map((s) => data.states.indexOf(s)).filter((i) => i >= 0));
  const allIndiaIx = data.states.indexOf(ALL_INDIA);
  const skipIx = new Set([data.causes.indexOf(GOVT_FUND), data.causes.indexOf(UNKNOWN_CAUSE)]);
  const yearIx = new Set((q.years ?? data.years).map((y) => data.years.indexOf(y)).filter((i) => i >= 0));
  const nYears = yearIx.size;
  if (causeIx.size === 0 || nYears === 0) return [];

  const accs = new Map<number, Acc>();
  for (const [co, y, c, s, projects, spent] of data.rows) {
    if (!yearIx.has(y)) continue;
    let a = accs.get(co);
    if (!a) {
      a = { total: 0, matchable: 0, cause: 0, inState: 0, allIndia: 0, causeProjects: 0, yearsInPlace: new Set(), lastCauseYear: -1 };
      accs.set(co, a);
    }
    a.total += spent;
    if (!skipIx.has(c)) a.matchable += spent;
    if (!causeIx.has(c)) continue;
    a.cause += spent;
    a.causeProjects += projects;
    if (spent > 0) a.lastCauseYear = Math.max(a.lastCauseYear, y);
    const here = stateIx.has(s);
    const national = s === allIndiaIx;
    if (here) a.inState += spent;
    if (national) a.allIndia += spent;
    if ((here || national) && spent > 0) a.yearsInPlace.add(y);
  }

  const causeNames = list(q.causes.map(causeLabel));
  const stateNames = q.states.length ? list(q.states) : "";
  const matches: FunderMatch[] = [];

  for (const [co, a] of accs) {
    if (a.cause <= 0 && a.causeProjects === 0) continue; // never funded these causes
    const signals: Signal[] = [];

    const focus = a.matchable > 0 ? a.cause / a.matchable : 0;
    signals.push({
      id: "focus", label: SIGNAL_LABELS.focus, score: focus,
      reason: `${pct(focus)} of its CSR spend (${formatLakh(a.cause)} of ${formatLakh(a.matchable)}) went to ${causeNames}.`,
    });

    const placed = a.inState + ALL_INDIA_WEIGHT * a.allIndia;
    const location = stateIx.size === 0 ? 1 : a.cause > 0 ? Math.min(1, placed / a.cause) : 0;
    signals.push({
      id: "location", label: SIGNAL_LABELS.location, score: location,
      reason: stateIx.size === 0
        ? "No state chosen, so location is not used to rank."
        : a.inState > 0
          ? `${formatLakh(a.inState)} of that was spent in ${stateNames}${a.allIndia > 0 ? `, plus ${formatLakh(a.allIndia)} on All-India projects (counted half)` : ""}.`
          : a.allIndia > 0
            ? `Nothing in ${stateNames}, but ${formatLakh(a.allIndia)} on All-India projects (counted half).`
            : `None of it was spent in ${stateNames}.`,
    });

    const years = a.yearsInPlace.size;
    const consistency = years / nYears;
    const lastYear = a.lastCauseYear >= 0 ? data.years[a.lastCauseYear] : undefined;
    signals.push({
      id: "consistency", label: SIGNAL_LABELS.consistency, score: consistency,
      reason: `Funded these causes${stateIx.size ? " in your states (or All India)" : ""} in ${years} of ${nYears} years${lastYear ? `; last gave to them in FY ${lastYear}` : ""}.`,
    });

    const annual = (stateIx.size === 0 ? a.cause : placed) / nYears;
    const scale = Math.min(1, Math.log10(1 + annual) / Math.log10(1 + SCALE_FULL_LAKH));
    signals.push({
      id: "scale", label: SIGNAL_LABELS.scale, score: scale,
      reason: `About ${formatLakh(annual)} a year on these causes${stateIx.size ? " in your states" : ""}.`,
    });

    if (q.askLakh && q.askLakh > 0 && a.causeProjects > 0) {
      const typical = a.cause / a.causeProjects;
      // 1 when equal, falling with the order-of-magnitude gap: 10× off → 0, 3× off → about 0.5.
      const size = typical > 0 ? Math.max(0, 1 - Math.abs(Math.log10(typical / q.askLakh))) : 0;
      signals.push({
        id: "size", label: SIGNAL_LABELS.size, score: size,
        reason: `Its average project on these causes is ${formatLakh(typical)}; you are seeking ${formatLakh(q.askLakh)}.`,
      });
    }

    const score = signals.reduce((n, s) => n + s.score, 0) / signals.length;
    matches.push({
      cin: data.companies[co].cin,
      name: data.companies[co].name,
      score,
      signals,
      matchedSpendLakh: stateIx.size === 0 ? a.cause : a.inState + a.allIndia,
      localSpendLakh: stateIx.size === 0 ? a.cause : a.inState,
      totalSpendLakh: a.total,
      lastYear,
    });
  }

  return matches.sort((x, y) => y.score - x.score || y.matchedSpendLakh - x.matchedSpendLakh || x.cin.localeCompare(y.cin));
}
