// Long routes: imports by name through 12 to 23 relays, some of them a `using`, with no read before the end. The definition looks at 20 places, so
// up to 18 relays it has to answer as rc2, and where more matter it has to stop and say why. Graph `i` is drawn from `i` alone.
import { constant, mark, symbols, take, use, type Event, type Graph, type Key, type Query } from "./graph";

export const FIRST = 0, COUNT = 720;
const NAMES = [10, 11, ...symbols.keys().filter(x => /^w\d$/.test(symbols[x]))];
/** The relays on the longest route of graph `index` */
export const relays = (index: number) => 12 + index % 12;

export function long(index: number): Graph {
  let seed = Math.imul(index + 31337, 0x9e3779b1) >>> 0 || 1;
  function draw(n: number) {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return (seed >>> 0) % n;
  }
  const by = () => !!draw(2), n = relays(index);
  const size = 4 + draw(3), mods = Array.from({ length: size }, (_, i) => i + 4);
  // The first two modules hold the source and another constant of the same value; the relays and the client are in the others.
  const source: Key = [4, 10], other: Key = [5, 10], places = mods.slice(2).flatMap(m => NAMES.map((x): Key => [m, x])).filter(([m, x]) => m !== 6 || x !== 10);
  if (places.length < n + 2) places.push(...NAMES.slice(1).map((x): Key => [5, x]));
  for (let i = places.length - 1; i > 0; --i) { const j = draw(i + 1); [places[i], places[j]] = [places[j], places[i]]; }
  const route = places.slice(0, n), client = places[n], second: Key = [6, 10], events: Event[] = [constant(...source, 1), constant(...other, 1)];
  const step = (to: Key, from: Key): Event[] =>
    to[1] === from[1] && to[0] !== from[0] && draw(3) ? [mark(...from), use(to[0], from[0])] : [take(...to, ...from, by())];
  const chain = [source, ...route, client];
  chain.slice(1).forEach((to, i) => events.push(...step(to, chain[i])));
  const direct = () => events.push(take(...second, ...source, by()), take(...client, ...second, by()));
  switch (Math.floor(index / 12) % 6) {
    case 0: // the same thing by a shorter route, and then the old one is led elsewhere
      direct(); events.push(take(...route[0], ...other, by()), constant(...other, 2)); break;
    case 1: // the same, and then the source changes
      direct(); events.push(constant(...source, 2)); break;
    case 2: // another thing
      events.push(constant(...other, 3), take(...client, ...other, by())); break;
    case 3: // a circle through all of it
      events.push(take(...route[0], ...client, by())); break;
    case 4: // the same, opened again
      events.push(take(...route[0], ...client, by()), take(...route[draw(n)], ...other, by())); break;
    default: // only the route
  }
  const end = events.length, queries: Query[] = [[end, ...client], [end, ...route[0]], [end, ...route[n >> 1]], [end, ...source]];
  return { edition: draw(2) ? "1.14" : "1.13", size, bare: [], events, queries };
}
