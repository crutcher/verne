// Tests of tools/typescript/src/generated.ts: tools/python/generated_test.py's cases, ported (#829), on a
// directory made for them.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT } from "../lib/toolkit.ts";
import { capped, checkOne, generators, KEYS, keyOf, main, mergedAsGenerated, mergeKeys, owning, readKeys, regenCommand, writeKeys } from "./generated.ts";

let root = "";
const gen = [process.execPath, "gen.ts"];

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "generated-"));
  writeFileSync(join(root, "gen.ts"), 'require("node:fs").writeFileSync("out.txt", "made\\n");\n');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test("current output", () => {
  writeFileSync(join(root, "out.txt"), "made\n");
  expect(checkOne(gen, ["out.txt"], root)).toEqual({ differ: [], err: null });
});

test("drift is reported and the file kept", () => {
  writeFileSync(join(root, "out.txt"), "edited by hand\n");
  expect(checkOne(gen, ["out.txt"], root).differ).toEqual(["out.txt"]);
  expect(readFileSync(join(root, "out.txt"), "utf8")).toBe("edited by hand\n");
});

test("a new output is removed again", () => {
  expect(checkOne(gen, ["out.txt"], root).differ).toEqual(["out.txt"]);
  expect(existsSync(join(root, "out.txt"))).toBe(false);
});

test("a failing generator gives its last line of error, and the file is kept", () => {
  writeFileSync(join(root, "out.txt"), "kept\n");
  writeFileSync(join(root, "bad.ts"), 'require("node:fs").writeFileSync("out.txt", "x"); console.error("one\\ntwo"); process.exit(3);\n');
  expect(checkOne([process.execPath, "bad.ts"], ["out.txt"], root)).toEqual({ differ: null, err: ["two"] });
  expect(readFileSync(join(root, "out.txt"), "utf8")).toBe("kept\n");
});

test("every listed output exists", () => {
  for (const { gen, outputs } of generators()) {
    expect(existsSync(join(ROOT, gen))).toBe(true);
    for (const o of outputs) expect(existsSync(join(ROOT, o))).toBe(true);
  }
});

test("a keyed generator's key follows its outputs, Base's source and the Julia, and the keys file round-trips", () => {
  const out = join(root, "out.txt");
  const base = join(root, "base");
  require("node:fs").mkdirSync(base);
  writeFileSync(out, "table\n");
  writeFileSync(join(base, "Base.jl"), "module Base end\n");
  const g = { gen: "tools/julia/base_methods.jl", command: ["/some/julia", "-O1", "tools/julia/base_methods.jl"], outputs: [out], needs: "julia", keyed: true };
  const julia = { id: "1.14.0-rc1 abc", base };
  const key = keyOf(g, julia);
  expect(keyOf(g, julia)).toBe(key);
  // The binary's path is the machine's: it isn't in the key.
  expect(keyOf({ ...g, command: ["/elsewhere/julia", "-O1", "tools/julia/base_methods.jl"] }, julia)).toBe(key);
  expect(keyOf({ ...g, command: ["/some/julia", "-O2", "tools/julia/base_methods.jl"] }, julia)).not.toBe(key);
  expect(keyOf(g, { ...julia, id: "1.14.0 def" })).not.toBe(key);
  writeFileSync(join(base, "Base.jl"), "module Base; end\n");
  const baseChanged = keyOf(g, julia);
  expect(baseChanged).not.toBe(key);
  writeFileSync(out, "edited by hand\n");
  expect(keyOf(g, julia)).not.toBe(baseChanged);

  const path = join(root, "keys.tsv");
  expect(readKeys(path).size).toBe(0);
  writeKeys(new Map([["tools/julia/z.jl", "2"], ["tools/julia/a.jl", "1"]]), path);
  expect(readFileSync(path, "utf8").split("\n").slice(1)).toEqual(["tools/julia/a.jl\t1", "tools/julia/z.jl\t2", ""]);
  expect([...readKeys(path)]).toEqual([["tools/julia/a.jl", "1"], ["tools/julia/z.jl", "2"]]);
});

test("a keyed generator's inputs are in its key, and naming none leaves the key as it was", () => {
  const out = join(root, "out2.txt");
  const input = join(root, "table.tsv");
  const base = join(root, "base2");
  require("node:fs").mkdirSync(base);
  writeFileSync(out, "table\n");
  writeFileSync(input, "a\n");
  writeFileSync(join(base, "Base.jl"), "module Base end\n");
  const julia = { id: "1.14.0-rc1 abc", base };
  const g = { gen: "tools/typescript/src/builtins_audit.ts", command: ["/bun", "tools/typescript/src/builtins_audit.ts"], outputs: [out], needs: "julia", keyed: true };
  expect(keyOf({ ...g, inputs: [] }, julia)).toBe(keyOf(g, julia));
  const key = keyOf({ ...g, inputs: [input] }, julia);
  expect(key).not.toBe(keyOf(g, julia));
  writeFileSync(input, "b\n");
  expect(keyOf({ ...g, inputs: [input] }, julia)).not.toBe(key);
});

test("the slow Julia generators are keyed, and only Julia ones", () => {
  const keyed = generators().filter((g) => g.keyed).map((g) => g.gen);
  expect(keyed).toContain("tools/julia/base_methods.jl");
  for (const g of generators().filter((g) => g.keyed)) expect(g.needs).toBe("julia");
});

test("a generator that needs Julia runs under the 1 GB cap, and no other (#2774)", () => {
  expect(capped({ needs: "julia" }, ["julia", "-O1", "x.jl"])).toEqual(["tools/shell/probe.sh", "--mem", "1G", "julia", "-O1", "x.jl"]);
  expect(capped({ needs: null }, ["bun", "x.ts"])).toEqual(["bun", "x.ts"]);
  // The cap is outside the command, so a key (the command's words after the binary) is as it was.
  for (const g of generators()) if (g.command) expect(g.command[0]).not.toContain("probe.sh");
});

test("--keys and --regen name their generators: with none they refuse and run nothing (#2774)", () => {
  const err = console.error;
  const said: string[] = [];
  console.error = (m: string) => said.push(m);
  try {
    expect(main(["--keys"])).toBe(2);
    expect(main(["--regen"])).toBe(2);
    expect(main(["--regen", "tools/julia/build_ids.jl"])).toBe(2);
    expect(main(["--rerun-keyed"])).toBe(2);
  } finally {
    console.error = err;
  }
  expect(said[0]).toContain("tools/julia/base_methods.jl");
  expect(said[2]).toContain("not a keyed generator");
  expect(regenCommand(["a.jl", "b.ts"])).toBe("bun tools/typescript/src/generated.ts --regen a.jl b.ts");
});

test(".gitattributes gives exactly the generated files merge=generated (#3390)", () => {
  const marked = readFileSync(join(ROOT, ".gitattributes"), "utf8")
    .split("\n")
    .filter((l) => /\smerge=generated$/.test(l))
    .map((l) => l.replace(/\s+merge=generated$/, "").replace(/^\//, ""));
  expect(marked).toEqual(mergedAsGenerated());
  // The prelude's and the builtins table's outputs, the conflicts #3390 counted, and the keys file.
  for (const f of ["crates/verne/lower/src/prelude_text.rt", "crates/verne/cli/src/prelude_pins.rt", "crates/verne/eval/src/ops.rt", KEYS]) {
    expect(marked).toContain(f);
  }
  // A generator with no command (a measurement) can't be rerun after a merge, so its outputs merge by lines.
  expect(marked).not.toContain("docs/design/inventory-coverage.json");
});

test("--fix reruns the generators that write the files named, or all; the keys file names the keyed ones", () => {
  const gens = generators();
  expect(owning(gens, []).length).toBe(gens.length);
  expect(owning(gens, ["crates/verne/cli/src/prelude_pins.rt"]).map((g) => g.gen)).toEqual(["tools/typescript/src/prelude.ts"]);
  expect(owning(gens, [KEYS]).every((g) => g.keyed)).toBe(true);
  expect(main(["--fix", "README.md"])).toBe(2);
});

test("the merge driver keeps ours and never conflicts; too few arguments is a usage error", () => {
  expect(main(["--driver", "base", "ours", "theirs", "x.rt"])).toBe(0);
  expect(main(["--driver", "base"])).toBe(2);
});

test("the keys file is merged by rows: a change of one side stays, and two different ones make the key stale", () => {
  const m = (...rows: [string, string][]) => new Map(rows);
  const base = m(["a", "1"], ["b", "1"], ["c", "1"], ["d", "1"]);
  const ours = m(["a", "2"], ["b", "1"], ["c", "2"], ["d", "2"], ["e", "1"]);
  const theirs = m(["a", "1"], ["b", "3"], ["c", "3"], ["d", "2"], ["f", "1"]);
  expect(mergeKeys(base, ours, theirs)).toEqual(m(["a", "2"], ["b", "3"], ["d", "2"], ["e", "1"], ["f", "1"]));
});

test("each generator comes after those whose outputs it reads", () => {
  const at = new Map<string, number>();
  generators().forEach((g, i) => g.outputs.forEach((o) => at.set(o, i)));
  generators().forEach((g, i) => {
    for (const f of g.inputs ?? []) expect([g.gen, f, (at.get(f) ?? -1) < i]).toEqual([g.gen, f, true]);
  });
});

test("what a build reads is made before it, by generators that are on the list", () => {
  const gens = generators().map((g) => g.gen);
  for (const g of generators()) for (const f of g.first ?? []) expect(gens.indexOf(f)).toBeGreaterThan(gens.indexOf(g.gen));
});
