# Presidents' Promises

What US presidents promise, and how checkable those promises are. Every promise
is pulled from the same kinds of speeches for every president, cites the lines
it came from, and is rated for how verifiable it is. Where a promise can be
checked, it gets a verdict that cites its evidence and names the readings it
depends on. Language is ambiguous; the product shows that ambiguity instead of
hiding it.

It is not a scorecard, not a fact-check, not a performance tracker. The reader
should leave understanding that "was the promise kept?" was never a
single-valued question. The longer aim: track each president's promises against
shared, transparent metrics — the kind of tracking most institutions take for
granted and government rarely gets.

## What it covers

Every promise comes from the same three source types, for every term:

- the **nomination acceptance speech**,
- the **final general-election debate** (the winner's turns only),
- the **inaugural address**.

Thirteen terms so far (1977–2029). Each source is kept verbatim and numbered in
`corpus/`, and every promise cites the exact lines it came from. How a sentence
becomes a promise (or an ambition, or nothing) is written down in
[corpus/PROTOCOL.md](corpus/PROTOCOL.md) and applied the same way to every
president. A statement from any other kind of occasion (a summit, an interview,
a press release) is not used, because not every president has one.

Every verifiable promise carries a kept, partly, broken, pending or indeterminate
verdict, and every verdict cites its evidence.

## Shape of the thing

One repo, deliberately. The corpus (`corpus/`) is the source of truth;
`npm run build:corpus` turns it into typed data for the site. The site has three
views: the board (`#`), the Charts page (`#charts`) and the method page
(`#method`). See [ARCHITECTURE.md](ARCHITECTURE.md).

## Develop

```
npm install      # react + vite; no external chart dependency
npm run dev      # local dev server
npm test         # vitest: corpus counts, board filters, charts, search
npm run validate # checks every promise's ids, refs and quotes against the sources
npm run build    # typecheck + static build to dist/
```

Add or change promises: edit `corpus/<term>/promises.yaml` following
`corpus/PROTOCOL.md`, then `npm run validate` and `npm run build:corpus`.

## Deploy

Static, no backend. GitHub Actions builds and deploys to GitHub Pages
(`.github/workflows/deploy.yml`, from `main`); Pages source must be set to
"GitHub Actions". The Vite `base` defaults to `/PresidentsPromises/`; set
`BASE_PATH=/` for a custom-domain or user-page deploy.

## What this deliberately is not

No verdict without evidence, no aggregate score, no party coloring, no causal
claims. A verdict says whether the promised outcome happened under a stated
reading, not whether the president alone caused it.
Comparing presidents means measuring their promises against the same metric, not
ranking them.
