// Keep the first entry of the two most frequent argument type tuples.
// Additional slots go to frequent pairs of tuple and event count. The
// count only selects candidates. Entry still matches the complete world.
import { strict as assert } from "node:assert";
import type { Profile } from "./profile";
import { ctors, page } from "./record";
import type { Graph } from "../reopen/graph";
import { ancestry } from "./context";

function symbols() {
  const pool = new Map<string, number>();
  return (g: Graph) => {
    const seen = new Map<number, number>();
    function intern(p: number): number {
      if (!seen.has(p)) {
        let key = g.name(p);
        if (key === "ℕ") key += g.nat(p);
        else for (let j = 0; j < g.arity(p); j++) key += "/" + intern(g.get(p, j));
        if (!pool.has(key)) pool.set(key, pool.size);
        seen.set(p, pool.get(key)!);
      }
      return seen.get(p)!;
    }
    return intern;
  };
}

export type Site = { owner: number; first: number; count: number; selected: boolean; base: boolean; changed: boolean };
export type Visit = { owner: number; start: number; site: number };
export function entries(p: Profile, owners: Uint32Array, hot: string[], limit: number) {
  const chosen = p.methods.map(m => hot.indexOf(m.name));
  const names = ctors(p.id), intern = symbols();
  type Shape = { count: number; versions: Map<number, number> };
  const shapes = p.methods.map(() => new Map<number, Shape>());
  const sites: Site[] = [], visits: Visit[] = [];
  const active: number[] = [];
  const print = new Uint8Array(p.moves);
  const at = new Int32Array(p.moves).fill(-1);
  let tick = 0;
  for (let i = 0; i < p.pages; i++) {
    const g = page(p.id, i, names), key = intern(g), stack = ancestry(g);
    const ages = new Map<number, number>();
    for (let j = 0; j < g.moves; j++, tick++) {
      const owner = owners[tick] >> 2;
      const s = g.get(g.roots[j], "state");
      const tasks = g.get(s, "tasks");
      // The emitter and binder both address the first task. Other
      // active tasks cannot use these graphs.
      let task = g.get(g.get(tasks, 0), 1);
      const current = g.ref(g.get(g.get(g.get(s, "threads"), 0), "runs"));
      const primary = g.ref(g.get(g.get(tasks, 0), 0)) === current;
      if (!primary) task = g.get(g.list(tasks).find(pair => g.ref(g.get(pair, 0)) === current)!, 1);
      const frames = g.get(task, "stack");
      const { depth: height, first } = stack(frames);
      print[tick] = first === 1 ? 1 : first ? 2 : 0;
      if (!primary || chosen[owner] < 0) continue;
      const frame = g.get(frames, 0);
      if (owners[tick] & 1) {
        const sig = key(g.get(frame, "called"));
        if (!shapes[owner].has(sig)) shapes[owner].set(sig, { count: 0, versions: new Map() });
        const shape = shapes[owner].get(sig)!;
        shape.count++;
        const events = g.get(g.get(s, "defs"), "events");
        if (!ages.has(events)) ages.set(events, limit === 2 ? 0 : g.list(events).length);
        const age = ages.get(events)!;
        if (!shape.versions.has(age)) {
          shape.versions.set(age, sites.length);
          sites.push({ owner, first: tick, count: 0, selected: false, base: false, changed: false });
        }
        const site = shape.versions.get(age)!;
        sites[site].count++;
        visits.push({ owner, start: tick, site });
      }
      // Recover the activation even after nested calls and exceptions.
      // The stack below an active frame has constant length for that call.
      if (owners[tick] & 1) active[height] = visits.length - 1;
      const index = active[height];
      if (index !== undefined && visits[index].owner === owner) at[tick] = index;
    }
  }
  assert.equal(tick, p.moves);
  for (const map of shapes) {
    const ordered = [...map.values()].sort((a, b) => b.count - a.count);
    for (const shape of ordered.slice(0, 2)) {
      const [first, ...others] = shape.versions.values();
      sites[first].base = sites[first].selected = true;
      for (const i of others) sites[i].changed = true;
    }
    const extra = ordered.flatMap(x => [...x.versions.values()]).filter(i => !sites[i].selected)
      .sort((a, b) => sites[b].count - sites[a].count || sites[a].first - sites[b].first);
    for (const i of extra.slice(0, limit - Math.min(ordered.length, 2))) sites[i].selected = true;
  }
  return { at, sites, visits, chosen, print };
}
