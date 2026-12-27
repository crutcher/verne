// Julia frames retain old statement values across jumps. Liveness here
// only chooses which details to hide behind a register at block entry.
// No cell disappears from the state, even on a suspended or failing move.
import { type V, field, pair } from "./values";
import { items } from "./entry";
import { stack } from "./check";

// Tags follow State.antt (Arg, Rhs, Stmt). Positive numbers stand for
// statement results and negatives for slots. Skip exception regions.
function analyse(body: V) {
  const statements = items(field(body, 1));
  if (statements.some(s => s.a.n === 5n)) return [];
  const nodes = statements.map((s, i) => {
    const uses = new Set<number>();
    function arg(x: V) {
      if (x.a.n === 0n) uses.add(-Number(x.b.a.n));
      if (x.a.n === 1n) uses.add(Number(x.b.a.n));
    }
    function rhs(x: V) {
      switch (Number(x.a.n)) {
        case 0: case 7: case 9: arg(x.b.a); break;
        case 1: case 2: case 5: case 6: case 11: items(x.b.a).forEach(arg); break;
        case 3: arg(x.b.a); arg(field(x, 2)); break;
        case 4: arg(x.b.a); items(field(x, 4)).forEach(arg); break;
        case 8: case 10: break;
        default: throw Error("unknown right hand side");
      }
    }
    let kill = 0;
    const next = [i + 1];
    switch (Number(s.a.n)) {
      case 0: rhs(s.b.a); kill = i + 1; break;
      case 1: rhs(field(s, 2)); kill = -Number(s.b.a.n); break;
      case 2: next[0] = Number(s.b.a.n) - 1; break;
      case 3: arg(s.b.a); next.push(Number(field(s, 2).n) - 1); break;
      case 4: arg(s.b.a); next.pop(); break;
      case 6: case 9: case 10: break;
      case 7: uses.add(Number(s.b.a.n)); break;
      case 8: kill = -Number(s.b.a.n); break;
      default: throw Error("unknown statement");
    }
    return { live: uses, kill, next };
  });
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = nodes.length; i--;) {
      const { live, kill, next } = nodes[i];
      const n = live.size;
      for (const j of next) if (nodes[j])
        for (const x of nodes[j].live) if (x !== kill) live.add(x);
      if (live.size !== n) changed = true;
    }
  }
  return nodes;
}

const bodies = new WeakMap<V, ReturnType<typeof analyse>>();

// Only the active frame changes on a normal move. Any frame below it
// was already the active frame at its calling statement.
export function widen(state: V, hide: (x: V) => V, dynamic?: (x: V) => V) {
  const aliases = new Map<V, V>();
  const frames = stack(state);
  if (!frames.a.n) return { state, aliases };
  const fr = frames.b.a, body = fr.a;
  if (!bodies.has(body)) bodies.set(body, analyse(body));
  const node = bodies.get(body)![Number(field(fr, 1).n) - 1];
  if (!node) return { state, aliases };

  // Rebuilt pairs have exactly the original runtime values. Reuse those
  // registers on the edge instead of constructing the same pairs twice.
  function rebuild(x: V, a: V, b: V) {
    if (a === x.a && b === x.b) return x;
    const y = pair(a, b);
    aliases.set(y, x);
    return y;
  }
  function cells(xs: V, i: number, step: number): V {
    if (!xs.a.n) return xs;
    const cell = xs.b.a, next = cells(xs.b.b, i + step, step);
    let value = cell;
    if (!node.live.has(i)) value = hide(cell);
    // After a run-time split, choices such as a zero shift result
    // must not specialise the rest of the loop to a literal word.
    // Keep its tag and type. Later tests see the original payload.
    else if (dynamic && !cell.open && cell.a.n && cell.b.a.n === 10n)
      value = change(cell, "bbba", dynamic);
    return rebuild(xs, xs.a, rebuild(xs.b, value, next));
  }
  function change(x: V, path: string, edit: (x: V) => V): V {
    if (!path) return edit(x);
    return path[0] === "a" ? rebuild(x, change(x.a, path.slice(1), edit), x.b)
      : rebuild(x, x.a, change(x.b, path.slice(1), edit));
  }
  // State.tasks, first task, stack, top frame, slots and vals.
  const top = "b".repeat(6) + "a" + "ba" + "ba" + "ba";
  const tree = change(state, top, frame => change(frame, "bb", xs =>
    rebuild(xs, cells(xs.a, -1, -1), rebuild(xs.b, cells(xs.b.a, 1, 1), xs.b.b))));
  return { state: tree, aliases };
}
