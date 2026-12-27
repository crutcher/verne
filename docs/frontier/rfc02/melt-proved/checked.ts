// One worker per method. Run tables from a checkout or recount the
// saved rows with --read. Put timing and scratch paths on stderr.
import { strict as assert } from "node:assert";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { antt } from "../evaluator/find";
import { lot } from "../melt/draw";
import { methods, prepare, term } from "../melt/prepare";
import { encodeImages } from "../melt/images";
import { storeLimit } from "./emit";
import type { trial } from "./trial";

const here = import.meta.dir, repo = resolve(here, "../../../..");
const work = process.env.EVAL_WORK;
const groups = { controls: "Ten controls", old: "First draw", fresh: "Second draw", blind: "Blind draw" };
type Group = keyof typeof groups;
type Row = { group: string; index: number; name: string; first: string; wall: number } &
  Partial<ReturnType<typeof trial> & { returns: number; throws: number; count: number; checked: number; failure: string }>;

function setup() {
  assert(work, "Set EVAL_WORK to an absolute scratch path");
  mkdirSync(work, { recursive: true });
  process.env.JOBS = "1";
  process.env.ANTT = antt();
  if (!process.env.RATTLE) {
    const git = Bun.spawnSync(["git", "rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: repo });
    assert(git.success, "Set RATTLE to the Rattle checkout");
    process.env.RATTLE = resolve(git.stdout.toString().trim(), "../../rattle");
  }
  assert(existsSync(term + "/step"), "Set TERM_DIR to the generated Core terms");
  if (process.env.BUILT === "1") {
    assert(existsSync(repo + "/bazel-bin/docs/frontier/rfc02/melt-proof/checker/bench/bench"),
      "Build the checker before using BUILT=1");
    return;
  }
  const build = Bun.spawnSync(["bazel", "build", "--jobs=1", "//docs/frontier/rfc02/melt-proof/checker/bench"],
    { cwd: repo, stderr: "inherit" });
  assert(build.success, "Checker build failed");
}

const picks = (group: Group) => group === "controls" ? [] : lot(group === "blind" ? group : group === "fresh");
function worker(group: Group | "file", index: number, file?: string, name?: string): Row {
  const start = performance.now();
  const p = Bun.spawnSync(["timeout", "-k", "2s", "598s", "bun", here + "/trial.ts", group, String(index),
    ...(file ? [file, name!] : [])], { env: { ...process.env }, stderr: "inherit" });
  const wall = +((performance.now() - start) / 1000).toFixed(3);
  if (!p.success) {
    const first = p.exitCode === 124 || p.exitCode === 137 ? "timeout" : "worker exit " + (p.signalCode ?? p.exitCode);
    const fallback = group === "file" ? name! : group === "controls" ? methods[index].name :
      picks(group)[index].header.split("(")[0];
    return { group, index, name: fallback, wall, first };
  }
  const row = JSON.parse(p.stdout.toString());
  assert.equal(row.index, index);
  assert.equal(row.group, group);
  return { ...row, wall };
}

const melted = (r: Row) => !r.first;
const accepted = (r: Row) => melted(r) && r.accepted === true;
const half = (r: Row) => accepted(r) && 2 * (r.returns! + r.throws!) >= r.count!;
const normal = (r: Row) => accepted(r) && 2 * r.returns! >= r.count!;
const yes = (b: boolean) => b ? "yes" : "no";
const code = (s: string) => "`" + s.replaceAll("|", "\\|").replaceAll("\n", " ") + "`";
const line = (...xs: unknown[]) => console.log("| " + xs.map(x => x ?? "–").join(" | ") + " |");

function table(group: Group, rows: Row[]) {
  assert.equal(rows.length, group === "controls" ? methods.length : picks(group).length);
  const score = (f: (r: Row) => boolean) => rows.filter(f).length;
  const passed = rows.filter(accepted);
  const sum = (field: "certificate" | "generation" | "seconds") =>
    passed.reduce((n, r) => n + r[field]!, 0);
  console.log("\n## " + groups[group] + "\n");
  console.log(score(melted) + " melted, " + score(accepted) + " accepted, " + score(half) +
    " accepted through the last move on at least half, " + score(normal) +
    " with ordinary returns on at least half.");
  console.log("Including partial graphs, " + score(r => !!r.accepted) + " passed the wire check and " +
    score(r => !!r.accepted && 2 * (r.returns! + r.throws!) >= r.count!) +
    " both passed and reached the last move on at least half.");
  console.log("Accepted melts total " + sum("certificate") + " certificate bytes, " +
    sum("generation").toFixed(3) + " s to emit and " + sum("seconds").toFixed(3) + " s to check.\n");
  const stops = new Map<string, number[]>();
  line("#", "Method", "Melt", "Wire", "Accept", "Half", "Normal", "Returns", "Throws",
    "Blocks", "Bound", "Cert B", "Emit s", "Check s", "Wall s", "First stop");
  line(...Array(16).fill("---"));
  for (const [i, r] of rows.entries()) {
    assert(r.group === group && r.index === i && typeof r.first === "string");
    if (r.blocks) {
      assert(r.certificate! > 0 && r.seconds! >= 0 && r.generation! >= 0);
      assert.equal(r.accepted, r.reason === "");
      if (r.count !== undefined) {
        assert.equal(r.count, group === "controls" ? 32 : 8);
        assert(r.returns! >= 0 && r.throws! >= 0 && r.returns! + r.throws! <= r.count);
      }
    }
    if (melted(r)) {
      assert(r.blocks && r.handoffs && r.count && !r.failure);
      assert.equal(r.returns! + r.throws!, r.count);
    }
    const stop = [r.first, r.reason, r.failure !== r.first && r.failure].filter(Boolean).join(" / ");
    if (!accepted(r)) {
      const cause = stop.split(" at ")[0];
      if (!stops.has(cause)) stops.set(cause, []);
      stops.get(cause)!.push(i + 1);
    }
    line(i + 1, code(r.name), yes(melted(r)), r.accepted === undefined ? undefined : yes(r.accepted),
      yes(accepted(r)), yes(half(r)), yes(normal(r)), r.returns, r.throws, r.blocks,
      r.bounded ? storeLimit : undefined, r.certificate, r.generation, r.seconds, r.wall, stop ? code(stop) : undefined);
  }
  if (stops.size) {
    console.log("\nFirst stops by row number\n");
    for (const [cause, indices] of stops) console.log("* " + code(cause) + " — " + indices.join(", "));
  }
}

function tables(groupsToRun: Group[], read?: string) {
  if (!read) {
    setup();
    if (groupsToRun.includes("controls")) process.env.STARTS ??= prepare();
    const images = new Set(groupsToRun.flatMap(picks).map(x => x.suite));
    if (images.size) process.env.IMAGES ??= encodeImages([...images]);
  }
  console.log("# Checked methods\n");
  console.log("See the [scoring rules](DETAILS.md#scoring). Wire includes partial graphs. Accept requires a melt.");
  console.log("Half includes throws. Normal counts ordinary returns. Bound gives a store capacity in cells.");
  for (const group of groupsToRun) {
    const path = resolve(read ?? work!, group + ".jsonl");
    if (!read) {
      writeFileSync(path, "");
      const length = group === "controls" ? methods.length : picks(group).length;
      for (let i = 0; i < length; i++) {
        const row = worker(group, i);
        appendFileSync(path, JSON.stringify(row) + "\n");
        console.error(group, i + 1, row.name, row.wall, row.first || "melt", row.reason || "");
      }
    }
    table(group, readFileSync(path, "utf8").trim().split("\n").map(s => JSON.parse(s)));
  }
}

const [mode, ...args] = process.argv.slice(2);
if (mode === "tables") {
  const read = args.indexOf("--read");
  const dir = read < 0 ? undefined : args.splice(read, 2)[1];
  assert(read < 0 || dir, "Expected a directory after --read");
  const selected = args.length ? args : Object.keys(groups);
  assert(selected.every(g => Object.hasOwn(groups, g)) && new Set(selected).size === selected.length);
  tables(selected as Group[], dir);
} else if (mode === "method") {
  const [file, name, arity = "1"] = args;
  assert(file && name && args.length <= 3 && /^[1-9]\d*$/.test(arity), "Expected FILE NAME [ARITY]");
  setup();
  const row = worker("file", +arity, resolve(file), name);
  console.log(JSON.stringify(row, null, 2));
  if (!accepted(row)) process.exitCode = 1;
} else throw Error("Use tables [--read DIR] [controls old fresh blind] or method FILE NAME [ARITY]");
