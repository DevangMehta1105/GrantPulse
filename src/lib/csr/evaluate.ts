/**
 * Module C, step 3: test the funder ranking against history.
 *
 * Every method sees only the training years. For each test query (a cause + a state), the
 * "right answers" are the companies that actually spent money on that cause in that state in
 * the test years. A method's top 10 is scored with precision@10 and recall@10.
 *
 * Methods:
 *   fit                 the fit score of match.ts (four signals, equal weights)
 *   fit minus <signal>  the same with one signal left out, to show what each adds
 *   past_cause_state    biggest past spenders on this cause in this state (a simple strong baseline)
 *   largest             biggest past CSR spenders overall, the same list for every query
 *   random              a random 10 of the companies active in the training years (expected value)
 */
import { ALL_INDIA, STATE_NOT_MENTIONED } from "./causes.ts";
import type { CsrData } from "./import.ts";
import { rankFunders, type SignalId } from "./match.ts";

export const K = 10;
const SIGNALS: SignalId[] = ["focus", "location", "consistency", "scale"];

export interface Query { cause: string; state: string; relevant: Set<string> }

export interface QueryResult {
  cause: string;
  state: string;
  relevant: number;
  /** Of the relevant companies, how many were active (any CSR spend) in the training years. */
  relevantKnown: number;
  /** method → number of relevant companies in its top K (expected value for random). */
  hits: Record<string, number>;
}

export interface EvalResult {
  trainYears: string[];
  testYears: string[];
  minRelevant: number;
  pool: number;
  methods: string[];
  queries: QueryResult[];
}

/** Companies that spent > 0 on `cause` in `state` during `years`, grouped by cause|state. */
export function spendersByCauseState(data: CsrData, years: string[]): Map<string, Set<string>> {
  const ys = new Set(years.map((y) => data.years.indexOf(y)));
  const out = new Map<string, Set<string>>();
  for (const [co, y, c, s, , spent] of data.rows) {
    if (!ys.has(y) || spent <= 0) continue;
    const k = `${data.causes[c]}|${data.states[s]}`;
    let set = out.get(k);
    if (!set) out.set(k, (set = new Set()));
    set.add(data.companies[co].cin);
  }
  return out;
}

/** Test queries: every real cause × real state with at least `minRelevant` funders in the test years. */
export function buildQueries(data: CsrData, causes: string[], testYears: string[], minRelevant: number): Query[] {
  const byKey = spendersByCauseState(data, testYears);
  const queries: Query[] = [];
  for (const [k, relevant] of byKey) {
    const [cause, state] = k.split("|");
    if (!causes.includes(cause) || state === ALL_INDIA || state === STATE_NOT_MENTIONED) continue;
    if (relevant.size >= minRelevant) queries.push({ cause, state, relevant });
  }
  return queries.sort((a, b) => a.cause.localeCompare(b.cause) || a.state.localeCompare(b.state));
}

const hitsIn = (top: string[], relevant: Set<string>) => top.filter((c) => relevant.has(c)).length;

export function evaluate(data: CsrData, opts: { trainYears: string[]; testYears: string[]; causes: string[]; minRelevant: number }): EvalResult {
  const { trainYears, testYears, minRelevant } = opts;
  const overlap = trainYears.filter((y) => testYears.includes(y));
  if (overlap.length) throw new Error(`Training and test years overlap: ${overlap.join(", ")}`);

  // Training-only aggregates for the baselines.
  const train = new Set(trainYears.map((y) => data.years.indexOf(y)));
  const total = new Map<string, number>();
  const causeState = new Map<string, Map<string, number>>();
  for (const [co, y, c, s, , spent] of data.rows) {
    if (!train.has(y)) continue;
    const cin = data.companies[co].cin;
    total.set(cin, (total.get(cin) ?? 0) + spent);
    const k = `${data.causes[c]}|${data.states[s]}`;
    let m = causeState.get(k);
    if (!m) causeState.set(k, (m = new Map()));
    m.set(cin, (m.get(cin) ?? 0) + spent);
  }
  const pool = [...total.keys()];
  const largest = [...total].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, K).map(([cin]) => cin);

  const methods = ["fit", ...SIGNALS.map((s) => `fit minus ${s}`), "past_cause_state", "largest", "random"];
  const queries = buildQueries(data, opts.causes, testYears, minRelevant).map((q): QueryResult => {
    const ranked = rankFunders(data, { causes: [q.cause], states: [q.state], years: trainYears });
    const hits: Record<string, number> = {};
    hits.fit = hitsIn(ranked.slice(0, K).map((m) => m.cin), q.relevant);
    for (const drop of SIGNALS) {
      const keep = (id: SignalId) => id !== drop;
      const rescored = ranked
        .map((m) => {
          const s = m.signals.filter((x) => keep(x.id));
          return { cin: m.cin, score: s.reduce((n, x) => n + x.score, 0) / s.length, tie: m.matchedSpendLakh };
        })
        .sort((a, b) => b.score - a.score || b.tie - a.tie || a.cin.localeCompare(b.cin));
      hits[`fit minus ${drop}`] = hitsIn(rescored.slice(0, K).map((m) => m.cin), q.relevant);
    }
    const past = [...(causeState.get(`${q.cause}|${q.state}`) ?? new Map<string, number>())]
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, K)
      .map(([cin]) => cin);
    hits.past_cause_state = hitsIn(past, q.relevant);
    hits.largest = hitsIn(largest, q.relevant);
    const known = pool.filter((c) => q.relevant.has(c)).length;
    hits.random = (K * known) / pool.length;
    return { cause: q.cause, state: q.state, relevant: q.relevant.size, relevantKnown: known, hits };
  });

  return { trainYears, testYears, minRelevant, pool: pool.length, methods, queries };
}

export interface MethodScore { method: string; precision: number; recall: number; queriesWithHit: number }

/** Macro-averages over queries: precision@K = hits/K, recall@K = hits/relevant. */
export function summarise(r: EvalResult, filter: (q: QueryResult) => boolean = () => true): MethodScore[] {
  const qs = r.queries.filter(filter);
  return r.methods.map((method) => ({
    method,
    precision: qs.reduce((n, q) => n + q.hits[method] / K, 0) / (qs.length || 1),
    recall: qs.reduce((n, q) => n + q.hits[method] / q.relevant, 0) / (qs.length || 1),
    queriesWithHit: qs.filter((q) => q.hits[method] >= 1).length,
  }));
}
