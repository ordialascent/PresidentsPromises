import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { CORPUS_TERMS, type CorpusPromise, type CorpusTerm, type Kind } from '../content/promises.generated.js';
import { BoardSettings } from '../promises/BoardSettings.js';
import { VERDICT_META, scopeSpan } from '../promises/model.js';
import {
  ATTEMPTS,
  TYPES,
  brokenEffort,
  keptByType,
  lineageChains,
  statusOf,
  topicGrid,
  type Attempt,
  type Chain,
  type ChartStatus,
  type PromiseType,
  type TopicCell,
} from '../charts/model.js';
import { THEMES } from './method.js';

const SHEETS = [
  { id: 'lineage', title: 'Promises that come back' },
  { id: 'topics', title: 'Topics by term' },
  { id: 'effort', title: 'Broken: did they try?' },
  { id: 'types', title: 'What kind of promise is kept?' },
] as const;
type SheetId = (typeof SHEETS)[number]['id'];

const sheetHref = (id: SheetId) => `#charts/${id}`;
const sheetDomId = (id: SheetId) => `chart-${id}`;

const yearOf = (t: CorpusTerm) => t.speechYear ?? t.from - 1;
const pct = (a: number, b: number) => (b === 0 ? 0 : Math.round((a / b) * 100));

/** "Under review" and the other verdict names, as the board writes them. */
const statusLabel = (s: ChartStatus) => VERDICT_META[s].label;

/**
 * The Charts page: a fixed set of charts, each showing something the board
 * (trend graph and bars) cannot. It shares the board's term scope, so a scope
 * set on one page carries over to the other. Every chart reads the same
 * verdicts the board does; under-review verdicts are hatched and left out of
 * every share, contested verdicts carry a ring. Each chart has its own link
 * (`#charts/<id>`).
 */
export function ChartsPage({
  scope,
  onScope,
}: {
  scope: ReadonlySet<string>;
  onScope: (next: Set<string>) => void;
}) {
  const terms = useMemo(() => CORPUS_TERMS.filter((t) => scope.has(t.key)), [scope]);

  // A link to one chart scrolls to it, also when the hash changes on this page.
  useEffect(() => {
    const go = () => {
      const id = window.location.hash.slice('#charts/'.length);
      if (!window.location.hash.startsWith('#charts/')) return;
      document.getElementById(sheetDomId(id as SheetId))?.scrollIntoView();
    };
    go();
    window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, []);

  return (
    <div className="page charts">
      <header className="masthead">
        <a className="method-back" href="#">
          ← All promises
        </a>
        <h1>Charts</h1>
        <p className="subtitle">
          What the promises look like across terms: which ones come back, what each president
          promised about, how broken promises were broken and which kinds are kept. Every figure
          comes from the same records and verdicts as the board.{' '}
          <a href="#method">How promises are chosen, rated and judged</a>
        </p>
      </header>

      <div className="ch-bar">
        <BoardSettings terms={CORPUS_TERMS} scope={scope} onScope={onScope} />
        <span className="ch-span">{scopeSpan(scope, CORPUS_TERMS)}</span>
        <nav className="ch-jump" aria-label="Jump to a chart">
          {SHEETS.map((s) => (
            <a key={s.id} href={sheetHref(s.id)}>
              {s.title}
            </a>
          ))}
        </nav>
      </div>

      <main>
        <Lineage terms={terms} scope={scope} />
        <Topics terms={terms} />
        <Effort terms={terms} />
        <Types terms={terms} />
      </main>
    </div>
  );
}

function Sheet({
  id,
  lead,
  children,
  note,
}: {
  id: SheetId;
  lead: string;
  children: ReactNode;
  note?: ReactNode;
}) {
  const title = SHEETS.find((s) => s.id === id)!.title;
  return (
    <section className="ch-sheet" id={sheetDomId(id)} aria-labelledby={`${sheetDomId(id)}-h`}>
      <div className="ch-head">
        <h2 id={`${sheetDomId(id)}-h`}>{title}</h2>
        <a className="ch-anchor" href={sheetHref(id)} aria-label={`Link to ${title}`}>
          #
        </a>
      </div>
      <p className="ch-lead">{lead}</p>
      {children}
      {note && <p className="ch-note">{note}</p>}
    </section>
  );
}

/** The verdict key, shared by the charts that draw verdicts. */
function VerdictKey({ only }: { only?: ChartStatus[] }) {
  const shown: ChartStatus[] = only ?? ['kept', 'partly', 'broken', 'indeterminate', 'review', 'pending'];
  return (
    <div className="ch-key">
      {shown.map((s) => (
        <span key={s}>
          <i className="ch-sw" data-v={s} />
          {statusLabel(s)}
        </span>
      ))}
    </div>
  );
}

// ---- Lineage ----------------------------------------------------------------

function dotTitle(p: CorpusPromise): string {
  const s = statusOf(p);
  const what =
    p.kind === 'ambition'
      ? 'ambition, no verdict'
      : s
        ? statusLabel(s) + (p.verdict?.uncertainty.verdict === 'contested' ? ' (contested)' : '')
        : p.quality === 'low'
          ? 'unverifiable, no verdict'
          : 'not judged yet';
  return `${p.restatement} (${what})`;
}

function Dot({ p }: { p: CorpusPromise }) {
  const s = statusOf(p);
  const title = dotTitle(p);
  return (
    <span
      className="ch-dot"
      data-v={s ?? 'none'}
      data-ambition={p.kind === 'ambition' || undefined}
      data-contested={p.verdict?.uncertainty.verdict === 'contested' || undefined}
      title={title}
      role="img"
      aria-label={title}
    />
  );
}

function Lineage({ terms, scope }: { terms: CorpusTerm[]; scope: ReadonlySet<string> }) {
  const chains = useMemo(() => lineageChains(CORPUS_TERMS, scope), [scope]);
  const judged = chains.filter((c) => c.judged).length;
  const cols: CSSProperties = { gridTemplateColumns: `minmax(120px, 1.8fr) repeat(${terms.length}, minmax(28px, 1fr))` };
  const lead =
    chains.length === 0
      ? 'No commitment in these terms comes back in another term of the scope. Pick more terms to compare.'
      : `${chains.length} commitments come back in more than one of these terms; ${judged} of them have at least one verdict. Each row is one commitment, each dot one time it was made, coloured by how it turned out that time.`;

  return (
    <Sheet
      id="lineage"
      lead={lead}
      note={
        <>
          Promises and ambitions are shown together: a commitment made firmly once and as a wish
          the next time is still the same commitment. Rows are joined only by links recorded in
          the corpus (a repeat, a refinement, or the same commitment by another president), so a
          missing line does not prove a commitment was new.
        </>
      }
    >
      {chains.length > 0 && (
        <>
          <div className="ch-scroll">
            <div className="ch-lin" style={{ minWidth: 130 + terms.length * 32 }} role="table" aria-label="Commitments that come back across terms">
              <div className="ch-lin-row ch-lin-head" style={cols} role="row">
                <span role="columnheader">Commitment</span>
                {terms.map((t) => (
                  <span key={t.key} role="columnheader">
                    {t.surname}
                    <br />
                    {yearOf(t)}
                  </span>
                ))}
              </div>
              {chains.map((c) => (
                <LineageRow key={c.members[0].promise.id} chain={c} terms={terms} style={cols} />
              ))}
            </div>
          </div>
          <div className="ch-key">
            <span>
              <i className="ch-line" />
              same president again
            </span>
            <span>
              <i className="ch-line" data-dash="true" />
              another president
            </span>
            <span>
              <i className="ch-sw ch-sw-round" data-v="none" />
              no verdict
            </span>
            <span>
              <i className="ch-sw ch-sw-round" data-v="none" data-ambition="true" />
              ambition
            </span>
            <span>
              <i className="ch-sw ch-sw-round" data-v="kept" data-contested="true" />
              contested verdict
            </span>
          </div>
          <VerdictKey />
        </>
      )}
    </Sheet>
  );
}

function LineageRow({ chain, terms, style }: { chain: Chain; terms: CorpusTerm[]; style: CSSProperties }) {
  const at = terms.map((t) => chain.members.filter((m) => m.termKey === t.key));
  const used = at.map((m, i) => (m.length ? i : -1)).filter((i) => i >= 0);
  const first = used[0];
  const last = used[used.length - 1];
  const prevUsed = (i: number) => [...used].reverse().find((j) => j < i);
  const nextUsed = (i: number) => used.find((j) => j > i);
  const differs = (a: number | undefined, b: number | undefined) =>
    a !== undefined && b !== undefined && terms[a].surname !== terms[b].surname;

  return (
    <div className="ch-lin-row" style={style} role="row">
      <span className="ch-lin-name" role="rowheader">
        {chain.latest.restatement}
        <small>{chain.latest.theme}</small>
      </span>
      {at.map((members, i) => {
        const inside = i > first && i < last;
        const has = members.length > 0;
        // The left half joins this term to the one before; the right half to the one after.
        const left = (has && i > first) || (!has && inside);
        const right = (has && i < last) || (!has && inside);
        const p = prevUsed(i);
        const n = nextUsed(i);
        const leftDash = has ? differs(p, i) : differs(p, n);
        const rightDash = has ? differs(i, n) : differs(p, n);
        return (
          <span
            key={terms[i].key}
            className="ch-lin-cell"
            role="cell"
            data-l={left ? (leftDash ? 'dash' : 'solid') : undefined}
            data-r={right ? (rightDash ? 'dash' : 'solid') : undefined}
          >
            {members.map((m) => (
              <Dot key={m.promise.id} p={m.promise} />
            ))}
          </span>
        );
      })}
    </div>
  );
}

// ---- Topics × terms ------------------------------------------------------------

type GridMode = 'count' | 'share' | 'kept';
const MODE_LABEL: Record<GridMode, string> = { count: 'Count', share: 'Share', kept: 'Kept share' };

function Topics({ terms }: { terms: CorpusTerm[] }) {
  const [kind, setKind] = useState<Kind>('promise');
  const [mode, setMode] = useState<GridMode>('count');
  const shown: GridMode = kind === 'ambition' && mode === 'kept' ? 'count' : mode;
  const rows = useMemo(() => topicGrid(terms, kind, THEMES), [terms, kind]);
  const max = Math.max(
    1,
    ...rows.flatMap((r) => r.cells.map((c) => (shown === 'share' ? (c.of ? c.n / c.of : 0) : c.n))),
  );
  const noun = kind === 'promise' ? 'promises' : 'ambitions';

  const cell = (c: TopicCell, t: CorpusTerm, theme: string) => {
    const where = `${theme}, ${t.label}`;
    if (c.n === 0) return <td key={t.key} className="ch-z" title={`${where}: none`}>·</td>;
    if (shown === 'kept') {
      const rv = c.review > 0 ? <span className="ch-rv" title={`${c.review} under review, left out`}>{c.review}</span> : null;
      if (c.settled === 0)
        return (
          <td key={t.key} className="ch-z" title={`${where}: ${c.n} ${noun}, no settled verdict`}>
            –{rv}
          </td>
        );
      const k = c.kept / c.settled;
      return (
        <td
          key={t.key}
          style={{ background: `color-mix(in srgb, var(--v-kept) ${Math.round(10 + k * 80)}%, var(--panel))`, color: k > 0.55 ? '#fff' : 'var(--ink)' }}
          title={`${where}: ${c.kept} kept of ${c.settled} settled${c.review ? `; ${c.review} under review, left out` : ''}`}
        >
          {pct(c.kept, c.settled)}
          <small>/{c.settled}</small>
          {rv}
        </td>
      );
    }
    const v = shown === 'share' ? c.n / c.of : c.n;
    const a = v / max;
    return (
      <td
        key={t.key}
        style={{ background: `color-mix(in srgb, var(--q-high) ${Math.round(6 + a * 84)}%, var(--panel))`, color: a > 0.5 ? '#fff' : 'var(--ink)' }}
        title={`${where}: ${c.n} of ${c.of} ${noun} (${pct(c.n, c.of)}%)`}
      >
        {shown === 'share' ? `${pct(c.n, c.of)}%` : c.n}
      </td>
    );
  };

  return (
    <Sheet
      id="topics"
      lead="What each president promised about, every topic against every term at once. The board can only show one topic at a time."
      note={
        shown === 'count'
          ? `${kind === 'promise' ? 'Promises' : 'Ambitions'} per topic and term. Darker means more. Terms with more ${noun} have more in every row, so switch to Share to compare terms fairly.`
          : shown === 'share'
            ? `Each term's ${noun} by topic, as a share of the term. Each column adds up to 100%.`
            : 'Kept share of the settled verdicts (kept, partly kept, broken), with the number settled after the slash. Small digits in the corner: verdicts under review, left out. Most cells hold fewer than five verdicts, so read the slash number first.'
      }
    >
      <div className="ch-controls">
        <span className="kind-switch" role="group" aria-label="Records">
          {(['promise', 'ambition'] as Kind[]).map((k) => (
            <button key={k} type="button" data-on={kind === k} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k === 'promise' ? 'Promises' : 'Ambitions'}
            </button>
          ))}
        </span>
        <span className="kind-switch" role="group" aria-label="Measure">
          {(['count', 'share', 'kept'] as GridMode[]).map((m) => (
            <button
              key={m}
              type="button"
              data-on={shown === m}
              aria-pressed={shown === m}
              disabled={m === 'kept' && kind === 'ambition'}
              title={m === 'kept' && kind === 'ambition' ? 'Ambitions never get a verdict' : undefined}
              onClick={() => setMode(m)}
            >
              {MODE_LABEL[m]}
            </button>
          ))}
        </span>
      </div>
      <div className="ch-scroll">
        <table className="ch-grid" style={{ minWidth: 110 + terms.length * 36 }}>
          <thead>
            <tr>
              <th scope="col">Topic</th>
              {terms.map((t) => (
                <th key={t.key} scope="col">
                  {t.surname}
                  <br />
                  {yearOf(t)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.theme}>
                <th scope="row">{r.theme.replace('-', ' ')}</th>
                {r.cells.map((c, i) => cell(c, terms[i], r.theme))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Sheet>
  );
}

// ---- Broken: did they try? --------------------------------------------------------

const ATTEMPT_LABEL: Record<Attempt, string> = {
  none: 'never attempted',
  initiated: 'attempted',
  'passed-chamber': 'passed one chamber',
};

function Stack({ counts, total, width }: { counts: Record<Attempt, number>; total: number; width: number }) {
  return (
    <div className="ch-stack" style={{ width: `${Math.max(width, 6)}%` }}>
      {ATTEMPTS.map((a) =>
        counts[a] ? (
          <span key={a} data-a={a} style={{ width: `${(counts[a] / total) * 100}%` }} title={`${counts[a]} ${ATTEMPT_LABEL[a]}`}>
            {counts[a]}
          </span>
        ) : null,
      )}
    </div>
  );
}

function Effort({ terms }: { terms: CorpusTerm[] }) {
  const rows = useMemo(() => brokenEffort(terms), [terms]);
  const total = { none: 0, initiated: 0, 'passed-chamber': 0 } as Record<Attempt, number>;
  for (const r of rows) for (const a of ATTEMPTS) total[a] += r.counts[a];
  const n = ATTEMPTS.reduce((s, a) => s + total[a], 0);
  const max = Math.max(1, ...rows.map((r) => r.broken));
  const running = terms.filter((t) => t.to > new Date().getFullYear());

  return (
    <Sheet
      id="effort"
      lead={
        n === 0
          ? 'No broken promises in these terms.'
          : `Of ${n} broken promises, ${total.none} were never attempted, ${total.initiated} were attempted (a bill, an order or a plan) and ${total['passed-chamber']} passed one chamber of Congress. The board shows every broken promise as one red block; this shows whether the president tried and failed, or never tried.`
      }
      note={
        <>
          Promises only; verdicts under review are left out.
          {running.length > 0 &&
            ` ${running.map((t) => t.label).join(' and ')}: the term is still running, so a promise that can still be kept is pending, not broken. Its broken promises so far are ones that can no longer be kept.`}
        </>
      }
    >
      {n > 0 && (
        <>
          <div className="ch-rows">
            {rows.map((r, i) => (
              <div className="ch-rows-line" key={r.key}>
                <span className="ch-rows-label">
                  {terms[i].label}
                  <small>{r.broken ? `${r.broken} broken` : 'none broken'}</small>
                </span>
                {r.broken ? <Stack counts={r.counts} total={r.broken} width={(r.broken / max) * 100} /> : <span />}
              </div>
            ))}
            <div className="ch-rows-line ch-rows-total">
              <span className="ch-rows-label">
                All shown
                <small>{pct(total.none, n)}% never attempted</small>
              </span>
              <Stack counts={total} total={n} width={100} />
            </div>
          </div>
          <div className="ch-key">
            {ATTEMPTS.map((a) => (
              <span key={a}>
                <i className="ch-sw" data-a={a} />
                {ATTEMPT_LABEL[a]}
              </span>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}

// ---- What kind of promise is kept? -----------------------------------------------------

const TYPE_LABEL: Record<PromiseType, { label: string; blurb: string }> = {
  action: { label: 'Action', blurb: 'do something: sign, propose, appoint' },
  ongoing: { label: 'Ongoing', blurb: 'keep doing something: protect, defend, keep' },
  outcome: { label: 'Outcome', blurb: 'bring about a result in the world' },
};

function Types({ terms }: { terms: CorpusTerm[] }) {
  const all = useMemo(() => keptByType(terms), [terms]);
  const per = useMemo(() => terms.map((t) => keptByType([t])), [terms]);
  const settled = TYPES.reduce((s, ty) => s + all[ty].settled, 0);

  return (
    <Sheet
      id="types"
      lead={
        settled === 0
          ? 'No settled verdicts in these terms.'
          : `Kept share by what a promise commits to: ${TYPES.map((ty) => `${TYPE_LABEL[ty].label.toLowerCase()} ${pct(all[ty].kept, all[ty].settled)}%`).join(', ')}. A term heavy in outcome promises keeps fewer for a reason the board does not show.`
      }
      note="Promises only, settled verdicts (kept, partly kept, broken); under review left out. Per term most cells hold fewer than ten verdicts, so the three bars at the top are the robust reading."
    >
      {settled > 0 && (
        <>
          <div className="ch-rows">
            {TYPES.map((ty) => {
              const r = all[ty];
              return (
                <div className="ch-rows-line" key={ty}>
                  <span className="ch-rows-label">
                    {TYPE_LABEL[ty].label}
                    <small>{r.settled ? `${pct(r.kept, r.settled)}% kept of ${r.settled}` : 'none settled'}</small>
                  </span>
                  {r.settled ? (
                    <div className="ch-stack" title={TYPE_LABEL[ty].blurb}>
                      {(['kept', 'partly', 'broken'] as const).map((v) =>
                        r[v] ? (
                          <span key={v} data-v={v} style={{ width: `${(r[v] / r.settled) * 100}%` }} title={`${r[v]} ${statusLabel(v).toLowerCase()} of ${r.settled}`}>
                            {r[v] / r.settled >= 0.08 ? r[v] : ''}
                          </span>
                        ) : null,
                      )}
                    </div>
                  ) : (
                    <span />
                  )}
                </div>
              );
            })}
          </div>
          <VerdictKey only={['kept', 'partly', 'broken']} />
          <div className="ch-scroll">
            <table className="ch-table">
              <caption>Kept share per term (settled verdicts after the slash)</caption>
              <thead>
                <tr>
                  <th scope="col">Term</th>
                  {TYPES.map((ty) => (
                    <th key={ty} scope="col" title={TYPE_LABEL[ty].blurb}>
                      {TYPE_LABEL[ty].label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {terms.map((t, i) => (
                  <tr key={t.key}>
                    <th scope="row">{t.label}</th>
                    {TYPES.map((ty) => {
                      const r = per[i][ty];
                      return (
                        <td key={ty}>
                          {r.settled ? (
                            <>
                              {pct(r.kept, r.settled)}%<small>/{r.settled}</small>
                            </>
                          ) : (
                            <span className="ch-dim">–</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Sheet>
  );
}
