// The new module graphs: imports by name that go round in circles, in both editions, and every way back to a name that a module
// already has. Nothing here says what a name means. Graph `i` is drawn from `i` alone, so the set is fixed by a range of numbers.
import { constant, macro, mark, set, symbols, take, use, weak, type Event, type Graph, type Key, type Query } from "./graph";

export const FIRST = 0, COUNT = 4000;

export function circle(index: number): Graph {
  let seed = Math.imul(index + 77001, 0x85ebca6b) >>> 0 || 1;
  function draw(n: number) {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return (seed >>> 0) % n;
  }
  function shuffle<T>(xs: T[]) {
    for (let i = xs.length - 1; i > 0; --i) {
      const j = draw(i + 1);
      [xs[i], xs[j]] = [xs[j], xs[i]];
    }
    return xs;
  }
  const size = 3 + index % 3;
  const mods = Array.from({ length: size }, (_, i) => i + 4);
  const bare = mods.filter(() => draw(5) === 0);
  const [a, b, c, d = c] = shuffle([...mods]);
  const by = () => !!draw(2), value = () => 11 + draw(3);
  const give = (m: number, x = 10) => draw(3) ? constant(m, x, value()) : set(m, x, value());
  const main: Event[] = [];
  switch (Math.floor(index / 6) % 10) {
    case 0: // a ring of explicit imports
      for (let i = 0; i < size; i++) main.push(take(mods[i], 10, mods[(i + 1) % size], 10, by()));
      break;
    case 1: // from a source, passed on, and back
      main.push(give(a), take(b, 10, a, 10, by()), take(c, 10, b, 10, by()), take(b, 10, c, 10, by()));
      break;
    case 2: // back through a plain `using`
      main.push(give(a), take(b, 10, a, 10, by()), mark(b, 10), use(c, b), take(b, 10, c, 10, by()));
      break;
    case 3: // the same, and the module on the way can have it from elsewhere too
      main.push(give(a), mark(a, 10), take(b, 10, a, 10, by()), mark(b, 10), use(c, b), use(c, d === c ? a : d), mark(d, 10),
        give(d === c ? a : d), take(b, 10, c, 10, by()));
      break;
    case 4: // two ways to one source: which one is it from?
      main.push(give(a), take(b, 10, a, 10, by()), take(c, 10, a, 10, by()), take(c, 10, b, 10, by()), constant(a, 10, value()));
      break;
    case 5: { // equal constants of two modules, and then one of them changes
      const v = value();
      main.push(constant(a, 10, v), constant(b, 10, v), take(c, 10, a, 10, by()), take(c, 10, b, 10, by()),
        constant(draw(2) ? a : b, 10, value()));
      break;
    }
    case 6: // a ring, opened again by another import
      main.push(take(a, 10, b, 10, by()), take(b, 10, a, 10, by()), give(c), take(draw(2) ? a : b, 10, c, 10, by()));
      break;
    case 7: // the name comes by `using`, and is then imported back
      main.push(give(a), mark(a, 10), use(b, a), mark(b, 10), draw(2) ? use(c, b) : take(c, 10, b, 10, by()), take(b, 10, c, 10, by()));
      break;
    case 8: // a circle through two names
      main.push(take(a, 10, b, 11, by()), take(b, 11, a, 10, by()), give(c, 11), take(b, 11, c, 11, by()), take(a, 11, a, 10, by()));
      break;
    default: // an import of what isn't there yet, twice, from itself, and over what is there
      main.push(take(a, 10, b, 10, by()), take(a, 10, b, 10, by()), take(a, 10, a, 10, by()), give(b), give(c), take(c, 10, a, 10, by()));
  }
  const noise: Event[] = [];
  for (const m of shuffle([...mods]).slice(0, 1 + draw(size))) {
    const x = 10 + (draw(4) ? 0 : 1), j = mods[draw(size)];
    switch (draw(9)) {
      case 0: noise.push(use(m, j)); break;
      case 1: noise.push(use(m, j), use(m, j)); break;
      case 2: noise.push(mark(m, x, draw(4) !== 0)); break;
      case 3: noise.push(weak(m, x)); break;
      case 4: noise.push(set(m, x, value())); break;
      case 5: noise.push(constant(m, x, value())); break;
      case 6: noise.push(macro(m), take(j, 12, m, 12, by())); break;
      default: noise.push(take(m, x, j, x, by()));
    }
  }
  // Mostly the story in its order, with the rest strewn in. Else all in any order.
  let events = draw(4) ? [...main] : shuffle([...main]);
  for (const e of noise) events.splice(draw(events.length + 1), 0, e);
  // Looks in between. No look may change an answer.
  for (let i = draw(4); i > 0; --i) {
    const m = mods[draw(size)];
    events.splice(draw(events.length + 1), 0, { m, expr: `:(isdefined(${symbols[m]}, :vx))`, term: `probe (${m}, 10)` });
  }
  const end = events.length;
  const queries: Query[] = [];
  const ask = (t: number, [m, x]: Key) => {
    if (!queries.some(([u, j, y]) => u === t && j === m && y === x)) queries.push([t, m, x]);
  };
  for (const m of mods) ask(end, [m, 10]);
  ask(end, [mods[draw(size)], 11]);
  for (let i = 0; i < 3; i++) ask(draw(end), [mods[draw(size)], draw(4) ? 10 : 11]);
  return { edition: index % 2 ? "1.13" : "1.14", size, bare, events, queries };
}
