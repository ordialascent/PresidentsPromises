import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CORPUS_TERMS } from './content/promises.generated.js';
import { scopeFromParam, scopeToParam } from './promises/model.js';
import { ChartsPage } from './pages/ChartsPage.js';
import { MethodPage } from './pages/MethodPage.js';
import { PromisesPage } from './pages/PromisesPage.js';

type Route = 'board' | 'method' | 'charts';

const routeOf = (hash: string): Route =>
  hash === '#method' ? 'method' : hash === '#charts' || hash.startsWith('#charts/') ? 'charts' : 'board';

/** The term scope as it stands in the address bar (`?terms=`). */
const scopeFromUrl = () =>
  scopeFromParam(new URLSearchParams(window.location.search).get('terms'), CORPUS_TERMS);

/**
 * Three pages on one hash: the promises board, the methodology page at
 * `#method` and the charts at `#charts` (one chart at `#charts/<id>`). The
 * board stays mounted while another page is open, so a reader who opens one
 * from a promise comes back to the same filters, the same open promise and the
 * same scroll position. The term scope belongs to the whole site: the board and
 * the charts share it, and it is kept in the URL so a link opens the same view.
 */
export function App() {
  const [route, setRoute] = useState<Route>(() => routeOf(window.location.hash));
  const [scope, setScope] = useState<ReadonlySet<string>>(scopeFromUrl);
  const boardScroll = useRef(0);

  useEffect(() => {
    const onHash = () => {
      const next = routeOf(window.location.hash);
      setRoute((cur) => {
        if (cur === 'board' && next !== 'board') boardScroll.current = window.scrollY;
        return next;
      });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const url = new URL(window.location.href);
    const param = scopeToParam(scope, CORPUS_TERMS);
    if (param === null) url.searchParams.delete('terms');
    else url.searchParams.set('terms', param);
    url.search = url.searchParams.toString().replace(/%2C/g, ','); // keep "2001,2017" readable
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
  }, [scope]);

  useLayoutEffect(() => {
    // The Charts page scrolls to a linked chart itself.
    if (route === 'charts' && window.location.hash.startsWith('#charts/')) return;
    window.scrollTo({ top: route === 'board' ? boardScroll.current : 0 });
  }, [route]);

  return (
    <>
      <div hidden={route !== 'board'}>
        <PromisesPage scope={scope} onScope={setScope} />
      </div>
      {route === 'method' && <MethodPage />}
      {route === 'charts' && <ChartsPage scope={scope} onScope={setScope} />}
    </>
  );
}
