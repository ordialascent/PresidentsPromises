import { describe, it, expect } from 'vitest';
import { CORPUS_TERMS, type CorpusPromise, type CorpusTerm } from '../src/content/promises.generated.js';
import { trackRecords } from '../src/promises/model.js';
import { brokenEffort, keptByType, lineageChains, topicGrid } from '../src/charts/model.js';
import { THEMES } from '../src/pages/method.js';

/** A minimal record: only the fields the charts read. */
function rec(id: string, over: Partial<CorpusPromise> & { links?: string[]; type?: 'action' | 'ongoing' | 'outcome' } = {}): CorpusPromise {
  const { links = [], type = 'action', ...rest } = over;
  return {
    id,
    kind: 'promise',
    theme: 'economy',
    restatement: id,
    quality: 'high',
    occurrences: [],
    protocol: {
      type,
      group: null,
      deadline: { stated: null, applied: '2000-01-20' },
      verifiability: { level: 'high', object: null, record: null, criterion: 'x', ambiguity: null },
      uncertainty: { extraction: 'clear', note: null },
      links: links.map((to) => ({ kind: 'repeats' as const, to })),
    },
    verdict: null,
    ...rest,
  };
}

function verdict(v: 'kept' | 'partly' | 'broken' | 'pending', extra: { review?: string; attempt?: 'none' | 'initiated' | 'passed-chamber' } = {}) {
  return {
    verdict: v,
    asOf: '2020-01-01',
    summary: '',
    attempt: extra.attempt ?? null,
    review: extra.review ?? null,
    evidence: [],
    uncertainty: { verdict: 'clear' as const, note: null },
  };
}

function term(key: string, surname: string, promises: CorpusPromise[], ambitions: CorpusPromise[] = []): CorpusTerm {
  return {
    key,
    name: surname,
    surname,
    from: Number(key.slice(0, 4)),
    to: Number(key.slice(0, 4)) + 4,
    termLabel: key,
    speechYear: Number(key.slice(0, 4)) - 1,
    label: `${surname} ${Number(key.slice(0, 4)) - 1}`,
    screening: { include: 0, others: 0, past: 0, describe: 0, conditional: 0, attack: 0, ceremony: 0 },
    screenedAdded: 0,
    promises,
    ambitions,
  };
}

describe('charts: lineage', () => {
  const A = term('2001', 'A', [rec('a1'), rec('a2')]);
  const B = term('2005', 'A', [rec('b1', { links: ['a1'] })]);
  const C = term('2009', 'B', [], [rec('c1', { kind: 'ambition', links: ['b1'] })]);
  const D = term('2013', 'B', [rec('d1', { links: ['a2'], verdict: verdict('kept') })]);
  const all = [A, B, C, D];
  const keys = (ts: CorpusTerm[]) => new Set(ts.map((t) => t.key));

  it('joins records through links in either direction and transitively, across kinds', () => {
    const chains = lineageChains(all, keys(all));
    expect(chains.map((c) => c.members.map((m) => m.promise.id))).toEqual([
      ['a1', 'b1', 'c1'],
      ['a2', 'd1'],
    ]);
    expect(chains[0].terms).toBe(3);
    expect(chains[0].latest.id).toBe('c1');
    expect(chains[0].judged).toBe(false);
    expect(chains[1].judged).toBe(true);
  });

  it('keeps a link through a term outside the scope, and drops chains left in one term', () => {
    const chains = lineageChains(all, keys([A, C]));
    expect(chains.map((c) => c.members.map((m) => m.promise.id))).toEqual([['a1', 'c1']]);
  });

  it('orders the real corpus by reach, and every chain spans at least two terms', () => {
    const chains = lineageChains(CORPUS_TERMS, keys(CORPUS_TERMS));
    expect(chains.length).toBeGreaterThan(0);
    for (const c of chains) expect(new Set(c.members.map((m) => m.termKey)).size).toBe(c.terms);
    for (let i = 1; i < chains.length; i++) expect(chains[i - 1].terms).toBeGreaterThanOrEqual(chains[i].terms);
  });
});

describe('charts: topics, effort and types', () => {
  it('counts topics per term and leaves under-review verdicts out of the kept share', () => {
    const t = term('2001', 'A', [
      rec('x', { theme: 'taxes', verdict: verdict('kept') }),
      rec('y', { theme: 'taxes', verdict: verdict('broken', { review: 'check' }) }),
      rec('z', { theme: 'health', verdict: verdict('pending') }),
    ]);
    const rows = topicGrid([t], 'promise', THEMES);
    expect(rows.map((r) => r.theme)).toEqual(['taxes', 'health']);
    expect(rows[0].cells[0]).toEqual({ n: 2, of: 3, kept: 1, settled: 1, review: 1 });
    expect(rows[1].cells[0]).toMatchObject({ n: 1, settled: 0 });
  });

  it('splits broken promises by attempt, without under-review ones', () => {
    const t = term('2001', 'A', [
      rec('x', { verdict: verdict('broken', { attempt: 'initiated' }) }),
      rec('y', { verdict: verdict('broken') }),
      rec('z', { verdict: verdict('broken', { attempt: 'passed-chamber', review: 'check' }) }),
    ]);
    expect(brokenEffort([t])[0]).toEqual({ key: '2001', broken: 2, counts: { none: 1, initiated: 1, 'passed-chamber': 0 } });
  });

  it('matches the board: broken and settled counts per term are the same', () => {
    const board = trackRecords(CORPUS_TERMS);
    const effort = brokenEffort(CORPUS_TERMS);
    CORPUS_TERMS.forEach((t, i) => {
      expect(effort[i].broken).toBe(board[i].counts.broken);
      const types = keptByType([t]);
      expect(types.action.settled + types.ongoing.settled + types.outcome.settled).toBe(board[i].settled);
      expect(types.action.kept + types.ongoing.kept + types.outcome.kept).toBe(board[i].counts.kept);
    });
  });

  it('every topic in the corpus is on the protocol list', () => {
    const rows = topicGrid(CORPUS_TERMS, 'promise', THEMES);
    const total = rows.reduce((n, r) => n + r.cells.reduce((m, c) => m + c.n, 0), 0);
    expect(total).toBe(CORPUS_TERMS.reduce((n, t) => n + t.promises.length, 0));
  });
});
