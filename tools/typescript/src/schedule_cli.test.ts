// Tests of tools/typescript/src/schedule.ts's arguments (#3382): what fails before any GitHub call.
// lib/plan.test.ts tests the planner itself.
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Gh } from "../lib/schedule.ts";
import { main } from "./schedule.ts";

const noGitHub: Gh = { graphql: () => { throw new Error("no GitHub in this test"); } };
const capture = () => { const io = { o: "", e: "", out: (t: string) => { io.o += t; }, err: (t: string) => { io.e += t; } }; return io; };

test("schedule.ts refuses a bad verb or flag, and a bad edges file, before GitHub", () => {
  for (const argv of [[], ["sync"], ["plan", "--edges"], ["plan", "--bogus"]]) {
    const io = capture();
    expect(main(argv, noGitHub, io)).toBe(2);
    expect(io.e).toContain("usage: schedule.ts plan");
  }
  const dir = mkdtempSync(join(tmpdir(), "schedule-cli-"));
  writeFileSync(join(dir, "edges.json"), JSON.stringify({ radii: [], lowering: {}, payback: { horizon_days: 4 }, collisions: [] }));
  const io = capture();
  expect(main(["plan", "--edges", join(dir, "edges.json")], noGitHub, io)).toBe(1);
  expect(io.e).toContain(".lowering.pull_hours");
});

test("plan --rows reads the rows from a file, with no GitHub call, and --json writes the plan (#3382, layer b)", () => {
  const dir = mkdtempSync(join(tmpdir(), "schedule-cli-"));
  const edges = { radii: [], lowering: { prefixes: ["lower"], labels: [], pull_hours: { high: 10, low: 0, unknown: 10 } }, payback: { horizon_days: 4 }, collisions: [] };
  const row = (number: number, title: string) => ({ number, title, labels: [], epic: false, blockers: [], estimate: 4, saves: null, subs: [] });
  writeFileSync(join(dir, "edges.json"), JSON.stringify(edges));
  writeFileSync(join(dir, "rows.json"), JSON.stringify({ default_hours: 2, rows: [row(1, "eval: a"), row(2, "lower: b")] }));
  const io = capture();
  expect(main(["plan", "--rows", join(dir, "rows.json"), "--edges", join(dir, "edges.json"), "--json", join(dir, "plan.json")], noGitHub, io)).toBe(0);
  const out = JSON.parse(readFileSync(join(dir, "plan.json"), "utf8"));
  expect(out.default_hours).toBe(2);
  expect(out.plan.map((p: { number: number }) => p.number)).toEqual([2, 1]);
  expect(io.o).toContain("#2  lower: b");
  // A row without the fields the planner reads is refused.
  writeFileSync(join(dir, "bad.json"), JSON.stringify({ rows: [{ number: 1 }] }));
  const bad = capture();
  expect(main(["plan", "--rows", join(dir, "bad.json"), "--edges", join(dir, "edges.json")], noGitHub, bad)).toBe(1);
  expect(bad.e).toContain("rows[0]: needs number, title, labels and blockers");
  // --spills adds the spill log's collisions: #1 now pushes #2 back past it.
  const spills = join(dir, "spill");
  mkdirSync(spills);
  writeFileSync(join(spills, "170-x.md"), "kind: cross-conflict\nissues: #1 #2\nminutes lost: 900\n");
  const pushed = capture();
  expect(main(["plan", "--rows", join(dir, "rows.json"), "--edges", join(dir, "edges.json"), "--spills", spills, "--json", join(dir, "plan2.json")], noGitHub, pushed)).toBe(0);
  expect(JSON.parse(readFileSync(join(dir, "plan2.json"), "utf8")).plan.map((p: { number: number }) => p.number)).toEqual([1, 2]);
  expect(pushed.o).toContain("collision: collides with #1 (spill 170 (900 min, undated))");
});
