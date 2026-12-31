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
  payback: { horizon_days: 4 }, collisions: [], couplings: [], spill_half_life_days: 3, ...more,
});

test("the repository's weak edges file parses", () => {
  const e = parseEdges(readFileSync(new URL("../../../docs/weak_edges.json", import.meta.url), "utf8"));
  for (const r of e.radii) expect(Object.keys(r.areas).length).toBeGreaterThan(0);  // which barrier is plan data: it changes with the directed change
  for (const c of e.collisions) expect(c.issues.length).toBeGreaterThan(1);
  expect(e.payback.horizon_days).toBe(4);
  expect(e.spill_half_life_days).toBe(3);
  expect(e.couplings.length).toBeGreaterThan(0);
});

test("a coupling pushes its `to` items while a `from` issue is open, whatever their ranks (#3687)", () => {
  // 20 (a pass) ranks before 21 (the semantic change it leans on): the pass is pushed, the change isn't.
  const e = edges({ couplings: [{ from: [21, 22], to: [20, 23, 24], hours: 3, why: "handler shapes" }] });
  const rows = [row(20, "passes: a pass"), row(21, "eval: handlers"), row(23, "passes: epic", { epic: true })];
  const a = adjustments(rows, e);
  expect(a.get(20)).toEqual([{ kind: "coupling", hours: 3, why: "leans on what #21 may change (handler shapes): rework if built first" }]);
  expect((a.get(21) ?? []).filter(x => x.kind === "coupling")).toEqual([]);
  expect(a.get(23)).toBeUndefined();  // an epic takes no place
  expect(a.get(24)).toBeUndefined();  // not in the queue
  expect(plan(rows.filter(r => !r.epic), a, 2).map(x => x.number)).toEqual([21, 20]);
  // Every `from` issue closed: no edge. One open outside the queue still counts.
  expect(adjustments([row(20, "passes: a pass")], e, new Set([20])).get(20)).toBeUndefined();
  expect(adjustments([row(20, "passes: a pass")], e, new Set([20, 22])).get(20)![0]!.why).toContain("#22");
  const good = { radii: [], lowering: { prefixes: [], labels: [], pull_hours: { high: 1, low: 0, unknown: 1 } }, payback: { horizon_days: 4 }, collisions: [] };
  expect(parseEdges(JSON.stringify(good)).couplings).toEqual([]);  // optional
  expect(() => parseEdges(JSON.stringify({ ...good, couplings: [{ from: [], to: [1], hours: 1, why: "x" }] }))).toThrow(/couplings\[0\]\.from: must name an issue/);
  expect(() => parseEdges(JSON.stringify({ ...good, couplings: [{ from: [1], to: [2, 1], hours: 1, why: "x" }] }))).toThrow(/#1 is in from too/);
});

test("parseEdges names the first bad path", () => {
  const good = { radii: [], lowering: { prefixes: [], labels: [], pull_hours: { high: 1, low: 0, unknown: 1 } }, payback: { horizon_days: 4 }, collisions: [] };
  expect(parseEdges(JSON.stringify({ ...good, "//": "a comment" })).collisions).toEqual([]);
  expect(parseEdges(JSON.stringify(good)).spill_half_life_days).toBe(3);  // the default
  expect(parseEdges(JSON.stringify({ ...good, spill_half_life_days: 7 })).spill_half_life_days).toBe(7);
  expect(() => parseEdges(JSON.stringify({ ...good, spill_half_life_days: 0 }))).toThrow(/spill_half_life_days: must be more than 0/);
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
  // Built the day the first was written: undated entries aren't decayed.
  const now = new Date("2026-12-28T00:00:00Z");
  expect(spillCollisions(files, now)).toEqual([
    { issues: [11, 12], hours: 0.5, why: "spill 160 (30 min, 0 d old)" },
    { issues: [12, 13], hours: 0.75, why: "spill 161 (45 min, undated): eval.rt, Store.antt" },
    { issues: [14, 15], hours: 1.5, why: "spill 162 (90 min, undated)" },
  ]);
  // loadEdges puts them after the file's own groups; a missing folder, or none, adds nothing.
  const dir = mkdtempSync(join(tmpdir(), "plan-spills-"));
  writeFileSync(join(dir, "edges.json"), JSON.stringify({ ...edges(), collisions: [{ issues: [1, 2], hours: 3, why: "by hand" }] }));
  writeFileSync(join(dir, files[0]!.name), files[0]!.text);
  writeFileSync(join(dir, "notes.txt"), "kind: cross-conflict\nissues: #8 #9\nminutes lost: 60\n");
  expect(loadEdges(join(dir, "edges.json"), dir, now).collisions.map(c => c.issues)).toEqual([[1, 2], [11, 12]]);
  expect(loadEdges(join(dir, "edges.json"), join(dir, "absent")).collisions).toHaveLength(1);
  expect(loadEdges(join(dir, "edges.json"), null).collisions).toHaveLength(1);
  // And they push the later item as a hand entry would.
  const rows = [row(11, "eval: a"), row(12, "eval: b")];
  expect(adjustments(rows, loadEdges(join(dir, "edges.json"), dir, now)).get(12))
    .toEqual([{ kind: "collision", hours: 0.5, why: "collides with #11 (spill 160 (30 min, 0 d old))" }]);
  // Built 3 days later, with the file's half-life of 3 days: half the push.
  expect(loadEdges(join(dir, "edges.json"), dir, new Date("2026-12-31T00:00:00Z")).collisions[1]!.hours).toBe(0.25);
});

test("a spill collision's push decays by age, summed over the entries naming the same issues (#3412)", () => {
  const spill = (name: string, when: string, minutes: number, issues = "#1 #2") =>
    ({ name, text: `---\nkind: cross-conflict\ncost: ${minutes} min\nwhen: ${when}\nissues: ${issues}\n---\n` });
  const now = new Date("2026-12-28T12:00:00Z");
  // 60 min at 0.5 d, 60 min at 3.5 d, the same group in another order: 60 × (0.5^(1/6) + 0.5^(7/6)) / 60.
  const got = spillCollisions([spill("170-a.md", "2026-12-28", 60), spill("171-b.md", "2026-12-25", 60, "#2 #1"),
    spill("172-c.md", "date 2027-01-05, later than the build", 30, "#3 #4")], now);
  expect(got).toEqual([
    { issues: [1, 2], hours: 1.34, why: "spill 170 (60 min, 0.5 d old); spill 171 (60 min, 3.5 d old)" },
    { issues: [3, 4], hours: 0.5, why: "spill 172 (30 min, 0 d old)" },
  ]);
  // A shorter half-life fades faster; an old enough entry rounds to nothing and gives no edge.
  expect(spillCollisions([spill("173.md", "2026-12-25", 60)], now, 1)[0]!.hours).toBe(0.09);
  expect(spillCollisions([spill("174.md", "2026-10-01", 60)], now)).toEqual([]);
  // The hand-written form's `date:` line counts too.
  expect(spillCollisions([{ name: "175.md", text: "kind: cross-conflict\ndate: 2026-12-22\nissues: #1 #2\nminutes lost: 60\n" }], new Date("2026-12-28T00:00:00Z"))[0]!.hours)
    .toBe(0.25);
});

test("a blocker inherits its transitive dependents' largest pull; pushes don't propagate (#3412)", () => {
  const e = edges({ collisions: [{ issues: [5, 4], hours: 2, why: "x" }] });
  const rows = [
    row(1, "eval: the root blocker"),                                    // blocks 2, which blocks 3 and 4
    row(2, "eval: the middle", { blockers: [1] }),
    row(3, "lower: pulled 3", { blockers: [2] }),                        // unknown impact: -3
    row(4, "tools: meta", { blockers: [2], saves: 2, estimate: 2 }),      // payback: nets 6
    row(5, "lower: pushed by colliding with 4", { blockers: [6] }),      // -3 own, +2 collision
    row(6, "lower: has its own pull already"),                           // -3 own: no top-up from 5's 3
    row(7, "eval: blocks only an epic"), row(8, "epic", { epic: true, blockers: [7], subs: [] }),
    row(9, "eval: in a cycle", { blockers: [10] }), row(10, "lower: in a cycle", { blockers: [9] }),
  ];
  const a = adjustments(rows, e);
  const of = (n: number) => (a.get(n) ?? []).map(x => [x.kind, x.hours, x.why.split(":")[0]]);
  expect(of(1)).toEqual([["inherited", -6, "inherited from #4"]]);       // max over 2, 3, 4: not the sum, 9
  expect(of(2)).toEqual([["inherited", -6, "inherited from #4"]]);
  expect(of(4)).toEqual([["payback", -6, "pays back in 1 days (saves 2 h/day, estimate 2 h)"]]);
  expect(of(6)).toEqual([["lowering", -3, "lowering, eval impact unknown (counted as high until surveyed)"]]);
  expect(of(5).map(x => x[0])).toEqual(["lowering", "collision"]);
  expect(of(7)).toEqual([]);                                              // an epic passes no pull
  expect(of(9)).toEqual([["inherited", -3, "inherited from #10"]]);      // a cycle ends
  expect(of(10).map(x => x[0])).toEqual(["lowering"]);
  // A push alone isn't inherited.
  const pushed = adjustments([row(1, "eval: a"), row(2, "eval: b", { blockers: [1] }), row(3, "eval: c")],
    edges({ collisions: [{ issues: [3, 2], hours: 5, why: "y" }] }));
  expect(pushed.get(1)).toBeUndefined();
  // Placing: a late blocker now moves up with its dependent, instead of holding it at the back.
  const late = [row(1, "eval: a"), row(2, "eval: b"), row(3, "eval: the blocker"), row(4, "lower: d", { blockers: [3] })];
  const e10 = edges({ lowering: { ...e.lowering, pull_hours: { high: 10, low: 0, unknown: 10 } } });
  expect(plan(late, adjustments(late, e10), 2).map(x => x.number)).toEqual([3, 4, 1, 2]);
  expect(plan(late, adjustments(late, e10).set(3, []), 2).map(x => x.number)).toEqual([1, 2, 3, 4]);
});
