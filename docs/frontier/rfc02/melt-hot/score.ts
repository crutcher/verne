// Run a graph afresh at each matching call, even under another graph.
// Keep the lengths of those prefixes. Replay the driver on these lengths
// afterwards, so nested successes can never be counted twice.
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { type V, field, loadCode, loadData } from "../melt/values";
import { stats } from "../melt/counter";
import { term } from "../melt/prepare";
import { enter, step } from "../melt-proved/run";
import { Encoder, same } from "./encode";
import { ctors, page } from "./record";
import { owners, profileOf } from "./profile";
import { candidate, nested, type Candidate, type Trial } from "./graphs";
import { entries } from "./entries";
import type { Ranking } from "./rank";

function mismatch(t: V, s: V, e: unknown) {
  if (e instanceof Error && e.message === "store capacity") return "store capacity";
  for (const [i, why] of [[7, "definitions"], [5, "address"], [2, "serials"], [3, "serials"], [4, "sites"]] as const) {
    const v = field(t, i);
    if (!v.open && !same(v, field(s, i))) return "changed " + why;
  }
  return "other entry guard";
}

type Live = { cursor: ReturnType<typeof enter>; index: number; nested: boolean };
type Counts = Record<string, number>;
function add(counts: Counts, name: string, n = 1) { counts[name] = (counts[name] ?? 0) + n; }
export type Detail = {
  moves: number; hit: number; launches: number; progressed: number; handoffs: number;
  isolated: number; stops: Counts; lost: Counts; trials: Trial[];
};

function score(id: string, rank: Ranking, repaired: boolean) {
  const root = loadCode(term + "/step").root;
  const p = profileOf(id), names = ctors(id), os = owners(id);
  const { at, sites, visits, chosen, print } = entries(p, os, rank.hot, repaired ? 4 : 2);
  const remaining = sites.map(site => site.count);
  let compiled = 0;
  const loaded = new Map<number, Candidate>();
  const outcomes = visits.map(() => ({ length: 0, shell: 0, stop: "" }));
  const details = rank.hot.map((): Detail => ({
    moves: 0, hit: 0, launches: 0, progressed: 0, handoffs: 0, isolated: 0, stops: {}, lost: {}, trials: [],
  }));
  for (const [i, k] of chosen.entries()) if (k >= 0) details[k].moves += p.methods[i].moves;
  const meter = stats();
  let live: Live[] = [], tick = 0, last: V | undefined;
  for (let i = 0; i < p.pages; i++) {
    const g = page(id, i, names);
    const enc = new Encoder(g, last);
    if (!i) assert(same(enc.state(0), loadData(process.env.EVAL_WORK + "/boots/" + id)), "AnTT boot " + id);
    for (let j = 0; j < g.moves; j++, tick++) {
      const index = at[tick];
      if (index >= 0 && visits[index].start === tick) {
        const { owner, site } = visits[index], k = chosen[owner];
        const result = outcomes[index];
        if (!sites[site].selected) result.stop = sites[site].changed ? "changed definitions" : "type budget";
        else {
          if (!loaded.has(site)) {
            assert.equal(sites[site].first, tick);
            if (++compiled % 8 === 0) Bun.gc(true);
            const c = candidate(root, enc.state(j), rank.callers.includes(rank.hot[k]), repaired);
            loaded.set(site, c);
            details[k].trials.push(c.trial);
          }
          const { graph, trial } = loaded.get(site)!;
          if (!--remaining[site]) loaded.delete(site);
          if (!graph) result.stop = trial.stop;
          else {
            const s = enc.state(j), b = graph.blocks[0];
            try {
              const cursor = enter(b, s, graph.bounded);
              live.push({ cursor, index, nested: false });
              details[k].launches++;
            } catch (e) {
              if ((e as { code?: string }).code !== "ERR_ASSERTION" &&
                  !(e instanceof Error && e.message === "store capacity")) throw e;
              result.stop = mismatch(b.state, s, e);
            }
          }
        }
      }
      if (!live.length) continue;
      live = live.filter(c => {
        const result = outcomes[c.index];
        if (os[tick] & 2) { result.stop = "host reply"; return false; }
        if (!c.nested && nested(c.cursor.block)) c.nested = true;
        const jump = step(c.cursor, meter);
        if (!jump.state) { result.stop = jump.why!; return false; }
        const next = enc.state(j + 1);
        assert(same(jump.state, next), id + " differing jump " + tick);
        result.length++;
        if (!c.nested) result.shell++;
        return true;
      });
    }
    last = enc.state(g.moves);
    if (process.memoryUsage().rss > 1_500_000_000) Bun.gc(true);
  }
  assert.equal(tick, p.moves);
  for (const c of live) outcomes[c.index].stop = "end";
  for (const [i, v] of visits.entries()) {
    const d = details[chosen[v.owner]], r = outcomes[i];
    assert(r.stop);
    add(d.stops, r.stop);
    if (r.length) d.progressed++;
    if (r.stop === "return" || r.stop === "throw") d.handoffs++;
  }

  // If a jump is already in progress, finish it. At its first uncovered
  // move only a new call can enter. Host replies have no quiet jump.
  const output = { direct: 0, below: 0, covered: 0 };
  function drive(only = -1, cut = -1, charge = false, base = false) {
    let until = 0, hits = 0;
    for (let i = 0; i < p.moves; i++) {
      const k = chosen[os[i] >> 2], v = at[i];
      if (i >= until && v >= 0 && visits[v].start === i && (!base || sites[visits[v].site].base) && (only < 0 || k === only)) {
        const result = outcomes[v];
        until = i + (cut === k ? result.shell : result.length);
      }
      if (charge && print[i]) {
        if (print[i] === 1) output.direct++; else output.below++;
        if (i < until) output.covered++;
      }
      if (i < until) {
        assert(!(os[i] & 2));
        hits++;
        if (charge && k >= 0) details[k].hit++;
      } else if (charge && k >= 0) {
        const why = v < 0 ? "no entry" : i < visits[v].start + outcomes[v].length
          ? "nested entry busy" : outcomes[v].stop;
        add(details[k].lost, why);
      }
    }
    return hits;
  }
  const hit = drive(-1, -1, true);
  const two = repaired ? drive(-1, -1, false, true) : hit;
  // Count a single graph family alone, also excluding self-recursion overlap.
  const until = details.map(() => 0);
  for (const [i, v] of visits.entries()) {
    const k = chosen[v.owner];
    if (v.start < until[k]) continue;
    details[k].isolated += outcomes[i].length;
    until[k] = v.start + outcomes[i].length;
  }
  const callers = rank.callers.map(name => {
    const k = rank.hot.indexOf(name);
    return { k, cut: drive(k, k), full: details[k].isolated, jointCut: drive(-1, k) };
  });
  const inside = details.reduce((n, d) => n + d.hit, 0);
  const hot = details.reduce((n, d) => n + d.moves, 0);
  const tail = p.moves - hot, outside = hit - inside;
  assert(outside >= 0 && outside <= tail);
  for (const d of details) assert.equal(d.hit + Object.values(d.lost).reduce((s,n) => s+n,0), d.moves);
  return { id, moves: p.moves, ending: p.ending, hit, two, hot, inside, tail, outside, output, details, callers,
    replay: outcomes.reduce((n,r) => n + r.length, 0) };
}
export type Score = ReturnType<typeof score>;
if (import.meta.main) {
  const [, id, phase] = process.argv.slice(2);
  assert(phase === "before" || phase === "after");
  const rank = JSON.parse(readFileSync(process.env.EVAL_WORK + "/ranking.json", "utf8"));
  console.log(JSON.stringify(score(id, rank, phase === "after")));
}
