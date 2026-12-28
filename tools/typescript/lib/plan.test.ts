// Tests of tools/typescript/lib/plan.ts (#3382): the weak edges' file, each kind of edge, and the
// two-pass order (feasible by blocked-by, ranked by the edges' hours).
import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { adjustments, evalImpact, isLowering, loadEdges, parseEdges, plan, type PlanRow, report, spillCollisions, type WeakEdges } from "./plan.ts";

const row = (number: number, title: string, more: Partial<PlanRow> = {}): PlanRow =>
  ({ number, title, labels: [], epic: false, blockers: [], estimate: 2, saves: null, subs: [], ...more });

const edges = (more: Partial<WeakEdges> = {}): WeakEdges => ({
  radii: [], lowering: { prefixes: ["lower"], labels: ["area:lower"], pull_hours: { high: 4, low: 0, unknown: 3 } },
  payback: { horizon_days: 4 }, collisions: [], ...more,
});

test("the repository's weak edges file parses", () => {
  const e = parseEdges(readFileSync(new URL("../../../docs/weak_edges.json", import.meta.url), "utf8"));
  expect(e.radii[0]!.barrier).toBe(3379);
  expect(e.payback.horizon_days).toBe(4);
});

test("parseEdges names the first bad path", () => {
  const good = { radii: [], lowering: { prefixes: [], labels: [], pull_hours: { high: 1, low: 0, unknown: 1 } }, payback: { horizon_days: 4 }, collisions: [] };
  expect(parseEdges(JSON.stringify({ ...good, "//": "a comment" })).collisions).toEqual([]);
  expect(() => parseEdges("{")).toThrow(/not JSON/);
  expect(() => parseEdges(JSON.stringify({ ...good, extra: 1 }))).toThrow(/\.extra: unknown key/);
  expect(() => parseEdges(JSON.stringify({ ...good, payback: { horizon_days: -1 } }))).toThrow(/payback\.horizon_days/);
  expect(() => parseEdges(JSON.stringify({ ...good, collisions: [{ issues: [1], hours: 1, why: "x" }] }))).toThrow(/two issues or more/);
  const radius = { name: "r", barrier: 9, change: [1], migration_hours: 2, areas: { "area:eval": 1.5 } };
  expect(() => parseEdges(JSON.stringify({ ...good, radii: [radius] }))).toThrow(/radii\[0\]\.areas\.area:eval: must be a share/);
});

test("lowering items and their eval impact", () => {
  const e = edges();
  expect(isLowering(row(1, "lower, eval: a thing"), e)).toBe(true);
  expect(isLowering(row(2, "eval: lower the bar"), e)).toBe(false);
  expect(isLowering(row(3, "syntax: x", { labels: ["area:lower"] }), e)).toBe(true);
  expect(evalImpact(row(4, "t", { labels: ["eval-impact:low"] }))).toBe("low");
  expect(evalImpact(row(5, "t", { labels: ["eval-impact:low", "eval-impact:high"] }))).toBe("unknown");
  expect(evalImpact(row(6, "t"))).toBe("unknown");
});

test("each kind of weak edge", () => {
  const e = edges({
    radii: [{ name: "the rework", barrier: 90, change: [80], migration_hours: 4, areas: { "area:eval": 0.5 } }],
    collisions: [{ issues: [12, 11, 99], hours: 1.5, why: "both edit desugar.rt" }],
  });
  const rows = [
    row(80, "rework epic", { epic: true, subs: [81] }), row(81, "eval: a rework layer", { labels: ["area:eval"] }),
    row(82, "eval: a layer filed apart (#80, layer c)", { labels: ["area:eval"] }),
    row(90, "barrier: the rework lands"),
    row(10, "eval: a feature", { labels: ["area:eval"] }),                 // half in the radius
    row(11, "types: x", { labels: ["radius:90", "area:eval"] }),          // fully, by its label
    row(12, "eval: held", { labels: ["area:eval"], blockers: [90] }),     // pass 1 holds it already
    row(13, "lower: a form", { labels: ["eval-impact:low"] }),            // pull 0: no edge
    row(14, "lower: another form"),                                       // unknown: pull 3
    row(15, "tools: meta", { saves: 2, estimate: 4 }),                    // pays back in 2 days, nets 4
    row(16, "tools: slow meta", { saves: 0.5, estimate: 4 }),             // 8 days: no edge
  ];
  const a = adjustments(rows, e);
  const of = (n: number) => (a.get(n) ?? []).map(x => [x.kind, x.hours]);
  expect(of(81)).toEqual([]);  // the change itself: a sub-issue
  expect(of(82)).toEqual([]);  // and a layer whose title names it
  expect(of(90)).toEqual([]);
  expect(of(10)).toEqual([["radius", 2]]);
  expect(of(11)).toEqual([["radius", 4]]);       // the collision group's first in rank keeps its place
  expect(of(12)).toEqual([["collision", 1.5]]);  // the barrier blocks it: no radius push, but it collides
  expect(of(13)).toEqual([]);
  expect(of(14)).toEqual([["lowering", -3]]);
  expect(of(15)).toEqual([["payback", -4]]);
  expect(of(16)).toEqual([]);
  // The barrier closed: no radius.
  expect(adjustments(rows, e, new Set([10, 11])).get(10)).toBeUndefined();
});

test("the order is feasible by blocked-by and ranked by the hours", () => {
  // Rank order: 1, 2, 3, 4, each 2 h. 4 is pulled 5 h (key 1), ahead of 2 and 3 but not of 1 (key 0).
  // 3 is pulled 9 h (key -5) but is blocked by 2, which is pushed 1 h (key 3): 3 waits for 2.
  const rows = [row(1, "a"), row(2, "b"), row(3, "c", { blockers: [2] }), row(4, "d"), row(5, "epic", { epic: true })];
  const adj = new Map([
    [4, [{ kind: "payback" as const, hours: -5, why: "w" }]],
    [3, [{ kind: "lowering" as const, hours: -9, why: "v" }]],
    [2, [{ kind: "radius" as const, hours: 1, why: "r" }]],
  ]);
  const p = plan(rows, adj, 2);
  expect(p.map(x => x.number)).toEqual([1, 4, 2, 3]);
  expect(p.map(x => [x.rank, x.first, x.start, x.key])).toEqual([[1, 1, 0, 0], [4, 4, 6, 1], [2, 2, 2, 3], [3, 3, 4, -5]]);
  expect(p.find(x => x.number === 3)!.held_by).toEqual([2]);
  expect(p.find(x => x.number === 2)!.held_by).toEqual([]);
  const lines = report(p);
  expect(lines[0]).toBe("   2  (rank    4, pass 1    4,   ↑2)  #4  d");
  // Pass 1 alone puts a blocked task after its blocker: its move is pass 2's only.
  const held = plan([row(1, "a", { blockers: [2] }), row(2, "b")], new Map(), 2);
  expect(held.map(x => [x.number, x.rank, x.first, x.place])).toEqual([[2, 2, 1, 1], [1, 1, 2, 2]]);
  expect(held[1]!.held_by).toEqual([2]);
  expect(report(held)).toEqual(["   2  (rank    1, pass 1    2,    =)  #1  a", "        held after #2 (pass 1: blocked by)"]);
  expect(lines).toContain("        held after #2 (pass 1: blocked by)");
  expect(report(p, true).filter(l => l.includes("#1 "))).toHaveLength(1);
  // Unestimated tasks cost the default; a blocker cycle still places everything.
  const cyc = plan([row(1, "a", { blockers: [2], estimate: null }), row(2, "b", { blockers: [1] })], new Map(), 3);
  expect(cyc.map(x => [x.number, x.start])).toEqual([[1, 0], [2, 3]]);
});

test("the spill log's cross-conflict entries with an issues line are collisions (#3382)", () => {
  const files = [
    // spill.ts's form: front matter, the cost as `cost:`.
    { name: "160-a-rebase.md", text: "---\nstatus: candidate\nkind: cross-conflict\ncost: 30 min\nwhen: 2026-12-28\nissues: #11 #12\n---\nfiles: lower.rt\n" },
    // The hand-written form: `key: value` lines at the top, `minutes lost:` and `files:`, and a note's stray number.
    { name: "161-x.md", text: "kind: cross-conflict\nissues: #12 and #13 (B107)\nfiles: eval.rt, Store.antt\nminutes lost: ~45 (survey, edits)\ncause: no claim\n" },
    // Bare numbers when the line has no `#`; hours in the cost.
    { name: "162-y.md", text: "kind: cross-conflict\nissues: 14, 15\ncost: 1.5 h\n" },
    // No edge: no issues line (past entries name PRs in free text), one issue, no cost, another kind.
    { name: "163.md", text: "kind: cross-conflict\ncolliding: #2829 vs #3014\nminutes lost: 20\n" },
    { name: "164.md", text: "kind: cross-conflict\nissues: #16\nminutes lost: 20\n" },
    { name: "165.md", text: "kind: cross-conflict\nissues: #17 #18\n" },
    { name: "166.md", text: "---\nkind: tool-surprise\ncost: 10 min\nissues: #19 #20\n---\n" },
  ];
  expect(spillCollisions(files)).toEqual([
    { issues: [11, 12], hours: 0.5, why: "spill 160" },
    { issues: [12, 13], hours: 0.75, why: "spill 161: eval.rt, Store.antt" },
    { issues: [14, 15], hours: 1.5, why: "spill 162" },
  ]);
  // loadEdges puts them after the file's own groups; a missing folder, or none, adds nothing.
  const dir = mkdtempSync(join(tmpdir(), "plan-spills-"));
  writeFileSync(join(dir, "edges.json"), JSON.stringify({ ...edges(), collisions: [{ issues: [1, 2], hours: 3, why: "by hand" }] }));
  writeFileSync(join(dir, files[0]!.name), files[0]!.text);
  writeFileSync(join(dir, "notes.txt"), "kind: cross-conflict\nissues: #8 #9\nminutes lost: 60\n");
  expect(loadEdges(join(dir, "edges.json"), dir).collisions.map(c => c.issues)).toEqual([[1, 2], [11, 12]]);
  expect(loadEdges(join(dir, "edges.json"), join(dir, "absent")).collisions).toHaveLength(1);
  expect(loadEdges(join(dir, "edges.json"), null).collisions).toHaveLength(1);
  // And they push the later item as a hand entry would.
  const rows = [row(11, "eval: a"), row(12, "eval: b")];
  expect(adjustments(rows, loadEdges(join(dir, "edges.json"), dir)).get(12)).toEqual([{ kind: "collision", hours: 0.5, why: "collides with #11 (spill 160)" }]);
});
