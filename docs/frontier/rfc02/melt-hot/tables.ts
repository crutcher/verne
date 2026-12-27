// Summarize only complete runs. The paired tables always use the same
// program histories and the same method list, including the test split.
import { strict as assert } from "node:assert";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { heat, pct, profiles, ranking, table, w } from "./rank";
import { samples, type Sample } from "./sample";
import type { Detail, Score } from "./score";

const rank = ranking();
const dest = w + "/tables";
mkdirSync(dest, { recursive: true });
copyFileSync(w + "/ranking.json", dest + "/ranking.json");

function sum<T>(rows: T[], f: (row: T) => number) { return rows.reduce((s, r) => s + f(r), 0); }
function combined(rows: Detail[], field: "lost" | "stops") {
  const totals = new Map<string, number>();
  for (const r of rows) for (const [why, n] of Object.entries(r[field])) totals.set(why, (totals.get(why) ?? 0) + n);
  return [...totals.entries()].sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

const totals: unknown[][] = [], graphs: unknown[][] = [], programs: unknown[][] = [], across: unknown[][] = [];
const stops: unknown[][] = [];
const phases = process.argv.includes("--baseline") ? ["before"] : ["before", "after"];
const groups: Sample[] = process.argv.includes("--profile") ? ["profile"] : ["profile", "test"];
for (const group of groups) {
  const runs = profiles(group);
  const order = heat(runs, w + "/" + group);
  if (group === "profile") assert.deepEqual(order, rank);
  const stem = dest + "/" + (group === "profile" ? "" : "test-");
  const methods = readFileSync(w + "/" + group + "/methods.tsv", "utf8").split("\n");
  writeFileSync(stem + "fifty.tsv", methods.slice(0,51).join("\n") + "\n");
  copyFileSync(w + "/" + group + "/loops.tsv", stem + "loops.tsv");
  for (const phase of phases) {
    const scores: Score[] = samples[group].map((id,i) => {
      const s: Score = JSON.parse(readFileSync(w + "/" + group + "/score-" + phase + "/" + id + ".json", "utf8"));
      assert.equal(id, s.id);
      assert.equal(s.moves, runs[i].moves);
      assert.equal(s.ending, runs[i].ending);
      assert.equal(s.details.length, rank.hot.length);
      assert.equal(s.hot, sum(s.details, d => d.moves));
      assert.equal(s.hit, sum(s.details, d => d.hit) + s.outside);
      assert(s.replay >= s.hit && s.moves >= s.hit);
      programs.push([group, phase, id, s.ending, s.moves, s.hot, s.inside, s.outside, s.hit, pct(s.hit, s.moves),
        s.two ?? s.hit]);
      return s;
    });
    const moves = sum(scores, s => s.moves), hit = sum(scores, s => s.hit);
    const all = scores.flatMap(s => s.details);
    const trials = all.flatMap(d => d.trials);
    const sent = trials.filter(t => t.full), accepted = sent.filter(t => t.full!.accepted);
    const total = [group, phase, scores.length, moves, sum(scores,s=>s.hot), sum(scores,s=>s.inside),
      sum(scores,s=>s.outside), hit, pct(hit,moves), trials.length, sent.length, accepted.length,
      sum(scores, s => s.replay), sum(scores, s => s.output.direct), sum(scores, s => s.output.below),
      sum(scores, s => s.output.covered), sum(scores, s => s.two ?? s.hit)];
    totals.push(total);
    console.log(total.join("\t"));
    const missed = combined(all, "lost");
    const tail = sum(scores, s => s.tail - s.outside);
    assert.equal(tail + sum(missed, x => x[1]) + hit, moves);
    table(dest + "/" + group + "-" + phase + "-lost.tsv", "moves pct cause",
      [[tail, pct(tail, moves), "outside fifty"], ...missed.map(([why, n]) => [n, pct(n,moves), why])]);
    const causes: unknown[][] = [];
    rank.hot.forEach((name, k) => {
      const ds = scores.map(s => s.details[k]);
      const ts = ds.flatMap(d => d.trials);
      const ok = ts.filter(t => t.full?.accepted);
      const m = sum(ds, d => d.moves), covered = sum(ds, d => d.hit);
      const lost = combined(ds, "lost");
      assert.equal(sum(lost, x => x[1]) + covered, m);
      for (const [why,n] of lost) causes.push([k + 1, n, pct(n,moves), why]);
      for (const [why,n] of combined(ds, "stops")) stops.push([group, phase, k + 1, n, why]);
      graphs.push([group, phase, k + 1, m, pct(m,moves), covered, pct(covered,moves),
        sum(ds, d => d.isolated), ts.length, ts.filter(t => t.full).length, ok.length,
        sum(ok, t => t.full!.blocks), sum(ds, d => d.launches), sum(ds,d=>d.progressed), sum(ds,d=>d.handoffs),
        lost[0]?.[0] ?? "-", name]);
    });
    table(dest + "/" + group + "-" + phase + "-causes.tsv", "rank moves pct cause", causes);
    rank.callers.forEach((name, i) => {
      const k = rank.hot.indexOf(name);
      const values = scores.map(s => s.callers[i]);
      assert(values.every(v => v.k === k));
      const ts = scores.flatMap(s => s.details[k].trials).filter(t => t.full?.accepted);
      assert(ts.every(t => t.cut?.accepted && t.cut.blocks <= t.full!.blocks));
      const cut = sum(values, v => v.cut), full = sum(values, v => v.full), alone = sum(values, v => v.jointCut);
      assert(cut <= full && full <= moves && alone <= moves);
      across.push([group, phase, k + 1, ts.length, sum(ts, t => t.cut!.blocks), sum(ts, t => t.full!.blocks),
        cut, full, pct(cut,moves), pct(full,moves), pct(full-cut,moves), alone, hit, pct(hit-alone,moves), name]);
    });
  }
}

table(dest + "/totals.tsv", "sample phase programs moves fifty in_fifty beyond_fifty hit pct selected sent accepted tested_jumps output_self output_callees output_hit two_types", totals);
table(dest + "/programs.tsv", "sample phase id ending moves fifty in_fifty beyond_fifty hit pct two_types", programs);
table(dest + "/hot.tsv", "sample phase rank moves pct hit hit_pct isolated selected sent accepted blocks entered advanced reported_handoffs main_loss method", graphs);
table(dest + "/stops.tsv", "sample phase rank calls reason", stops);
table(dest + "/across.tsv", "sample phase rank pairs cut_blocks full_blocks cut_moves full_moves cut_pct full_pct gain_pp joint_cut joint_full joint_gain_pp caller", across);
