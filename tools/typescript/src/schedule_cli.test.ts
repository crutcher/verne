// Tests of tools/typescript/src/schedule.ts's arguments (#3382): what fails before any GitHub call.
// lib/plan.test.ts tests the planner itself.
import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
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
