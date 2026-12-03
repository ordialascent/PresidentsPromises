# Architecture

One repo, kept deliberately lean. The product is still being discovered, so the
guiding rule is: **do not cement a structure the product hasn't asked for yet.**
Two invariants are load-bearing and worth protecting; almost everything else is
meant to be cheap to change.

## Layout

```
src/
  content/      promises.generated.ts: the corpus as typed data, generated
                by scripts/build-corpus.mjs. Never edited by hand.
  promises/     the front-page board: the settings bar (terms, kind, scale), the chart,
                and the searchable, filterable list of every promise. fuzzy.ts is a domain-neutral
                string matcher; search.ts is the policy that ranks promises
                with it.
  charts/       the Charts page's numbers (model.ts): recurring commitments,
                topics by term, broken promises by attempt, kept share by type.
                Pure functions over the corpus, read the same way as the board.
  pages/        the board, the methodology page (#method) and the Charts
                page (#charts, one chart at #charts/<id>).
  App.tsx       the hash routes and the term scope, which the board and the
                charts share and the URL keeps (?terms=).
corpus/         the sources, verbatim and numbered, with promises.yaml and
                verdicts.yaml per term, and PROTOCOL.md.
scripts/        validate-corpus.mjs (ids, refs, quotes) and build-corpus.mjs.
```

## Invariant 1 — every verdict is judged, cited and visible as such

Kept/broken verdicts (`corpus/*/verdicts.yaml`) are judged by a reader under
`corpus/PROTOCOL.md` §6, and every one cites its evidence. Nothing in the app
computes or overrides one. `scripts/build-corpus.mjs` attaches each verdict to
its promise (`verdict`); `verdictFor` turns it into what the list and detail
show, and `trackRecords` counts them per term for the board's track-record
table. A verdict with a `review` note is provisional: it shows as "under
review" and stays out of the kept share until the note is removed. The track
record always counts the whole corpus; clicking a section sets the list's term
and verdict filters to that cell.

## Invariant 2 — the same criteria for every term

Every term is drawn from the same three source types and extracted and judged
under the same protocol. The app applies one set of rules to every term: no
per-president constants, no party colours, no special cases. A change to a rule
is a change for every term at once.

## Kind and tier

Every record is a `promise` (firm language) or an `ambition` (wishes and
obligations, see `corpus/PROTOCOL.md`). The board shows one kind at a time: the
kind setting swaps what sits in each term's `promises` slot (`termsOfKind`), and
every view below reads that slot unchanged. Only promises can get a verdict.

A record's tier (`quality`) is its protocol verifiability level: `high`,
`medium` or `low`. Every term is extracted under the same protocol, so bars
compare directly and deltas are drawn between every pair of adjacent terms.

## One filter state, owned by the list

The page owns one filter state: a multi-select per facet (topic, president,
term, verifiability, verdict; `Filters` in `model.ts`) plus the search text.
It narrows **the list only**. The filter bar under the search box is where it
is shown and changed.

- Within a facet the picks are alternatives (Bush *or* Obama); across facets
  they narrow together (`filterRows`). Nothing picked means the facet is off.
- Each option shows how many rows it would leave given the *other* facets
  (`facetCounts`). A facet never counts against itself, so picking one option
  still shows what another would add. Options at zero are left out unless
  picked; since a menu's own picks don't change its counts, it never
  reshuffles under the cursor. The legend likewise leaves out chips whose
  count is zero in the current scope.
- The charts above always draw the whole corpus of the current kind. They are
  shortcuts into the filter bar: a bar block sets term + verifiability to that
  cell, a track-record section sets term + verdict, the tier and verdict
  legends toggle verifiability and verdict. Clicking the same cell again clears it. Cells the filters
  leave out are dimmed, so the charts show what the list is showing.
- Search narrows the list alone. It is the reader's own question, not a claim
  about the corpus.

The list is the standing view: it starts with every promise, and everything
above narrows it.

## What would erode the design (don't)

- Editing `promises.generated.ts` by hand instead of the corpus.
- A verdict without evidence, or a provisional one counted as settled.
- Fetching a verdict-bearing figure live at render time.
- Letting one of the board's views narrow its own counts. Topics and categories
  count each other so that neither offers a dead end; the moment either one also
  counts itself, the chip you clicked reads zero and the way back is gone.
- Letting the legend reflow — re-sorting it, dropping an emptied chip, or
  letting a count's width change — while a filter moves.
