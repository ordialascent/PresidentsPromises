import type { CorpusPromise, CorpusTerm, Kind, VerdictValue } from '../content/promises.generated.js';
import { SETTLED } from '../promises/model.js';

/**
 * The Charts page's numbers. Every chart reads the corpus as the board does
 * (the same terms, the same verdicts, under-review verdicts left out of every
 * share), so a figure here always matches the board for the same scope.
 */

/** A verdict as the charts show it: under review apart from its provisional reading. */
export type ChartStatus = VerdictValue | 'review';

/** The status a record shows, or null when it has no verdict (ambition, unverifiable, unjudged). */
export function statusOf(p: CorpusPromise): ChartStatus | null {
  if (p.kind === 'ambition' || !p.verdict) return null;
  return p.verdict.review ? 'review' : p.verdict.verdict;
}

/** A settled verdict (kept, partly, broken) that is not under review: the base of every kept share. */
export const isSettled = (p: CorpusPromise): boolean => {
  const s = statusOf(p);
  return s !== null && s !== 'review' && SETTLED.includes(s);
};

const recordsOf = (t: CorpusTerm, kind: Kind | 'both'): CorpusPromise[] =>
  kind === 'promise' ? t.promises : kind === 'ambition' ? t.ambitions : [...t.promises, ...t.ambitions];

// ---- Lineage -------------------------------------------------------------

export interface LineageMember {
  promise: CorpusPromise;
  termKey: string;
}

export interface Chain {
  /** Members in the scope, oldest term first. */
  members: LineageMember[];
  /** How many terms in the scope the commitment appears in. */
  terms: number;
  /** The latest wording, used as the row's name. */
  latest: CorpusPromise;
  /** Whether any member in the scope has a verdict. */
  judged: boolean;
}

/**
 * Commitments that come back across terms. Records are joined by the links
 * the corpus records (`repeats`, `refines`, `shared`), in either direction and
 * transitively, over the whole corpus, so a link through a term outside the
 * scope still joins the two ends. A chain is shown when its members fall in at
 * least two terms of the scope. Promises and ambitions are joined alike: a
 * commitment said firmly once and as a wish the next time is the same commitment.
 */
export function lineageChains(all: CorpusTerm[], scope: ReadonlySet<string>): Chain[] {
  const where = new Map<string, LineageMember>();
  for (const t of all) for (const p of recordsOf(t, 'both')) where.set(p.id, { promise: p, termKey: t.key });

  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== undefined && parent.get(r) !== r) r = parent.get(r)!;
    let y = x;
    while (y !== r) {
      const next = parent.get(y)!;
      parent.set(y, r);
      y = next;
    }
    return r;
  };
  for (const id of where.keys()) parent.set(id, id);
  for (const { promise } of where.values()) {
    for (const link of promise.protocol.links) {
      if (!where.has(link.to)) continue;
      const a = find(promise.id);
      const b = find(link.to);
      if (a !== b) parent.set(a, b);
    }
  }

  const order = new Map(all.map((t, i) => [t.key, i]));
  const groups = new Map<string, LineageMember[]>();
  for (const [id, m] of where) {
    if (!scope.has(m.termKey)) continue;
    const root = find(id);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root)!.push(m);
  }

  const chains: Chain[] = [];
  for (const members of groups.values()) {
    const terms = new Set(members.map((m) => m.termKey)).size;
    if (terms < 2) continue;
    members.sort((a, b) => order.get(a.termKey)! - order.get(b.termKey)! || a.promise.id.localeCompare(b.promise.id));
    chains.push({
      members,
      terms,
      latest: members[members.length - 1].promise,
      judged: members.some((m) => statusOf(m.promise) !== null),
    });
  }
  const firstTerm = (c: Chain) => order.get(c.members[0].termKey)!;
  return chains.sort(
    (a, b) =>
      b.terms - a.terms ||
      Number(b.judged) - Number(a.judged) ||
      firstTerm(a) - firstTerm(b) ||
      a.latest.restatement.localeCompare(b.latest.restatement),
  );
}

// ---- Topics × terms ------------------------------------------------------

export interface TopicCell {
  /** Records of this topic in the term. */
  n: number;
  /** Records of the term (the share's base). */
  of: number;
  kept: number;
  settled: number;
  /** Verdicts under review, left out of the kept share. */
  review: number;
}

export interface TopicRow {
  theme: string;
  cells: TopicCell[];
}

/** One row per topic (in `themes` order) that occurs in at least one term of `terms`. */
export function topicGrid(terms: CorpusTerm[], kind: Kind, themes: readonly string[]): TopicRow[] {
  return themes
    .map((theme) => ({
      theme,
      cells: terms.map((t) => {
        const all = recordsOf(t, kind);
        const ps = all.filter((p) => p.theme === theme);
        return {
          n: ps.length,
          of: all.length,
          kept: ps.filter((p) => isSettled(p) && statusOf(p) === 'kept').length,
          settled: ps.filter(isSettled).length,
          review: ps.filter((p) => statusOf(p) === 'review').length,
        };
      }),
    }))
    .filter((r) => r.cells.some((c) => c.n > 0));
}

// ---- Broken: did they try? -------------------------------------------------

export const ATTEMPTS = ['none', 'initiated', 'passed-chamber'] as const;
export type Attempt = (typeof ATTEMPTS)[number];

export interface EffortRow {
  key: string;
  counts: Record<Attempt, number>;
  /** Broken promises in the term (not under review). */
  broken: number;
}

/**
 * How far each broken promise got: never attempted, attempted (a bill, an
 * order or a plan), or passed one chamber of Congress. Under-review verdicts
 * are left out. A broken verdict without an attempt recorded counts as never
 * attempted, the protocol's default.
 */
export function brokenEffort(terms: CorpusTerm[]): EffortRow[] {
  return terms.map((t) => {
    const counts: Record<Attempt, number> = { none: 0, initiated: 0, 'passed-chamber': 0 };
    for (const p of t.promises) {
      if (statusOf(p) !== 'broken') continue;
      counts[(p.verdict!.attempt ?? 'none') as Attempt] += 1;
    }
    return { key: t.key, counts, broken: ATTEMPTS.reduce((a, k) => a + counts[k], 0) };
  });
}

// ---- What kind of promise is kept? -------------------------------------------

export const TYPES = ['action', 'ongoing', 'outcome'] as const;
export type PromiseType = (typeof TYPES)[number];

export interface TypeRecord {
  kept: number;
  partly: number;
  broken: number;
  settled: number;
}

/** Settled verdicts by promise type, over the given terms together. */
export function keptByType(terms: CorpusTerm[]): Record<PromiseType, TypeRecord> {
  const out = Object.fromEntries(
    TYPES.map((ty) => [ty, { kept: 0, partly: 0, broken: 0, settled: 0 }]),
  ) as Record<PromiseType, TypeRecord>;
  for (const t of terms) {
    for (const p of t.promises) {
      if (!isSettled(p)) continue;
      const r = out[p.protocol.type];
      r[p.verdict!.verdict as 'kept' | 'partly' | 'broken'] += 1;
      r.settled += 1;
    }
  }
  return out;
}
