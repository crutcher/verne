import { expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cited, collect, count, file, largestCited, main, nextNumber, parse, type Place, render, reportSpills, slug, worktrees } from "./spill.ts";

const temp = () => mkdtempSync(join(tmpdir(), "spill-"));
const put = (path: string, text: string) => {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, text);
};
const names = (dir: string) => readdirSync(dir).filter((n) => !n.startsWith(".")).sort();

function run(argv: string[], where: Place, stdin = ""): { status: number; out: string[]; err: string[] } {
  const out: string[] = [];
  const err: string[] = [];
  const status = main(argv, { out: (l) => out.push(l), err: (l) => err.push(l), stdin: () => stdin }, () => where);
  return { status, out, err };
}

const REPORT = `## What I did

Two layers, both up.

## Spills

- kind: tool-surprise; cost: 10 min; when: 2026-12-25, #1801
  Doing: a probe of closure names.
  Missed: plain \`julia\` outside the repository is 1.13.
  Index fix: a PITFALLS entry.
- \`schedule.py review\` takes minutes per call.
- kind: no-such-kind; cost: 5 min
  Doing: something else.

## Checks

- static passed
`;

test("a report's Spills section is one candidate per item, loose ones kept as unsorted", () => {
  const got = reportSpills(REPORT, "a469d9", "2026-12-26");
  expect(got).toEqual([
    {
      kind: "tool-surprise",
      cost: "10 min",
      when: "2026-12-25, #1801",
      from: "a469d9",
      body: "Doing: a probe of closure names.\nMissed: plain `julia` outside the repository is 1.13.\nIndex fix: a PITFALLS entry.",
    },
    { kind: "unsorted", cost: "?", when: "2026-12-26", from: "a469d9", body: "`schedule.py review` takes minutes per call." },
    { kind: "unsorted", cost: "5 min", when: "2026-12-26", from: "a469d9", body: "Doing: something else." },
  ]);
});

test("a report with no section, or one that says none, has no spills", () => {
  expect(reportSpills("## Checks\n- static passed\n", "", "d")).toEqual([]);
  expect(reportSpills("## Spills\n\nnone\n\n## Checks\n", "", "d")).toEqual([]);
  expect(reportSpills("**Spills:** none\n\n**Checks:** ok\n", "", "d")).toEqual([]);
  expect(reportSpills("## Spills\n- None.\n", "", "d")).toEqual([]);
  // The bold form, with items, ends at the next bold label.
  const bold = reportSpills("**Spills:**\n- one thing\n- another\n\n**Checks:** all passed\n- not a spill\n", "", "d");
  expect(bold.map((s) => s.body)).toEqual(["one thing", "another"]);
});

test("numbers are never reused: past the files, .last, and the numbers the docs cite", () => {
  const dir = join(temp(), "scratch/spill");
  expect(nextNumber(dir, 0)).toBe(1);
  expect(nextNumber(dir, 61)).toBe(62);
  expect(file(dir, "a\n", "First one", 61)).toBe("062-first-one.md");
  expect(file(dir, "b\n", "Second", 61)).toBe("063-second.md");
  // Both handled and deleted: the next is still 064.
  for (const n of names(dir)) rmSync(join(dir, n));
  expect(file(dir, "c\n", "third", 61)).toBe("064-third.md");
  expect(cited("(spill 004), spills 013 and 060; (spills 023, 024) and spill 9")).toEqual([4, 13, 60, 23, 24]);
  expect(largestCited()).toBeGreaterThanOrEqual(61);
  expect(slug("`schedule.py review` takes minutes per call, every time it is run")).toBe("schedule-py-review-takes-minutes-per-call-every");
  expect(slug("???")).toBe("spill");
});

test("collect moves the other worktrees' files into the main checkout's folder, renumbered", () => {
  const root = temp();
  const [mainTree, a, b] = [join(root, "main"), join(root, "pool-05"), join(root, "pool-11")];
  put(join(a, "scratch/spill/001-prove-up.md"), "---\nstatus: candidate\nkind: tool-surprise\ncost: ~40 min\nwhen: 2026-12-25\n---\n**Doing:** x\n");
  put(join(a, "scratch/spill/002-given.md"), "---\nstatus: candidate\nkind: feature-gap\ncost: 5 min\nwhen: w\nfrom: someone\n---\nbody\n");
  put(join(b, "scratch/spill/a469d9.md"), "- 2026-12-25, #1801, ~10 min: plain julia is 1.13\n");
  put(join(b, "scratch/spill/empty.md"), "\n");
  put(join(mainTree, "scratch/spill/070-old.md"), render({ kind: "missing-doc", cost: "1 h", when: "w", from: "", body: "old" }));

  expect(collect(mainTree, [a, b], 61, "2026-12-26", true)).toEqual([
    `would move ${join(a, "scratch/spill/001-prove-up.md")}`,
    `would move ${join(a, "scratch/spill/002-given.md")}`,
    `would move ${join(b, "scratch/spill/a469d9.md")}`,
  ]);
  expect(names(join(mainTree, "scratch/spill"))).toEqual(["070-old.md"]);

  const moved = collect(mainTree, [a, b], 61, "2026-12-26");
  expect(moved.map((m) => m.split(" -> ")[1])).toEqual(["scratch/spill/071-prove-up.md", "scratch/spill/072-given.md", "scratch/spill/073-a469d9.md"]);
  const dir = join(mainTree, "scratch/spill");
  expect(names(dir)).toEqual(["070-old.md", "071-prove-up.md", "072-given.md", "073-a469d9.md"]);
  // The source is gone, so a second run moves nothing; the empty file is left alone.
  expect(names(join(a, "scratch/spill"))).toEqual([]);
  expect(names(join(b, "scratch/spill"))).toEqual(["empty.md"]);
  expect(collect(mainTree, [a, b], 61, "2026-12-26")).toEqual([]);
  // Where it came from: added, kept if given, and a loose file wrapped whole.
  expect(parse(readFileSync(join(dir, "071-prove-up.md"), "utf8"))).toEqual({
    fields: { status: "candidate", kind: "tool-surprise", cost: "~40 min", when: "2026-12-25", from: "pool-05" },
    body: "**Doing:** x\n",
  });
  expect(parse(readFileSync(join(dir, "072-given.md"), "utf8"))?.fields.from).toBe("someone");
  expect(parse(readFileSync(join(dir, "073-a469d9.md"), "utf8"))).toEqual({
    fields: { status: "candidate", kind: "unsorted", cost: "?", when: "2026-12-26", from: "pool-11" },
    body: "- 2026-12-25, #1801, ~10 min: plain julia is 1.13\n",
  });

  expect(count(dir)).toEqual([`4 spill candidates in ${dir}`, "   1  feature-gap  (5 min)", "   1  missing-doc  (1 h)", "   1  tool-surprise  (~40 min)", "   1  unsorted  (?)"]);
});

test("the command line: add, report, collect and count, all into the main checkout", () => {
  const root = temp();
  const where: Place = { main: join(root, "main"), others: [join(root, "pool-05")], floor: 61, today: "2026-12-26" };
  const dir = join(where.main, "scratch/spill");

  const added = run(["add", "--kind", "tool-surprise", "--cost", "10 min", "--from", "a469d9", "julia is 1.13"], where, "**Doing:** a probe\n");
  expect(added).toEqual({ status: 0, out: ["scratch/spill/062-julia-is-1-13.md"], err: [] });
  expect(readFileSync(join(dir, "062-julia-is-1-13.md"), "utf8")).toBe("---\nstatus: candidate\nkind: tool-surprise\ncost: 10 min\nwhen: 2026-12-26\nfrom: a469d9\n---\n**Doing:** a probe\n");

  expect(run(["report", "--from", "b7"], where, REPORT).out).toEqual([
    "scratch/spill/063-a-probe-of-closure-names.md",
    "scratch/spill/064-schedule-py-review-takes-minutes-per-call.md",
    "scratch/spill/065-something-else.md",
  ]);
  expect(run(["report"], where, "all fine\n").out).toEqual(["no spills in the report"]);

  put(join(root, "pool-05/scratch/spill/001-x.md"), "loose\n");
  expect(run(["collect", "--dry-run"], where).out).toEqual([`would move ${join(root, "pool-05/scratch/spill/001-x.md")}`]);
  expect(run(["collect"], where).out).toEqual([`${join(root, "pool-05/scratch/spill/001-x.md")} -> scratch/spill/066-x.md`]);
  expect(run(["collect"], where).out).toEqual(["no spills in the other worktrees"]);
  expect(existsSync(join(root, "pool-05/scratch/spill/001-x.md"))).toBe(false);

  expect(run(["count"], where).out).toEqual([`5 spill candidates in ${dir}`, "   3  unsorted  (?, 5 min, ?)", "   2  tool-surprise  (10 min, 10 min)"]);

  // A cross-conflict names its issues on a line of the front matter, which lib/plan.ts reads (#3382).
  const cross = run(["add", "--kind", "cross-conflict", "--cost", "25 min", "--issues", "#2874 #3403", "two builds"], where, "Doing: a rebase\n");
  expect(cross.status).toBe(0);
  expect(readFileSync(join(dir, cross.out[0]!.replace("scratch/spill/", "")), "utf8")).toContain("kind: cross-conflict\ncost: 25 min\nwhen: 2026-12-26\nissues: #2874 #3403\n---\n");
  expect(reportSpills("## Spills\n- kind: cross-conflict; cost: 1 h; issues: #1 #2\n  a rebase\n", "", "d")[0]).toMatchObject({ kind: "cross-conflict", issues: "#1 #2", body: "a rebase" });

  // Refusals: a kind that isn't one, no body, and a wrong command line.
  expect(run(["add", "--kind", "oops", "--cost", "1 min", "x"], where, "b").err[0]).toMatch(/no kind `oops`/);
  expect(run(["add", "--kind", "unsorted", "--cost", "1 min", "x"], where, " \n").status).toBe(2);
  expect(run(["add", "x"], where).status).toBe(2);
  expect(run([], where).status).toBe(2);
});

test("the worktrees are this repository's, the main checkout first", () => {
  const all = worktrees();
  expect(all.length).toBeGreaterThan(0);
  expect(existsSync(join(all[0] as string, "tools/typescript/src/spill.ts")) || existsSync(join(all[0] as string, ".git"))).toBe(true);
});
