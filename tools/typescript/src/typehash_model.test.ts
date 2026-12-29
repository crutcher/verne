/**
 * Tests of typehash_model.ts, the type-hash oracle (#1610): it recomputes every value two recorded
 * runs of the reference printed, and its parts agree with values the Rattle port's tests pin. (Ported from
 * tools/python/typehash_model_test.py, #2115.)
 */
import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { capturing } from "../lib/output.ts";
import { ROOT } from "../lib/toolkit.ts";
import { bswap64, check, INT64, Model, symhash } from "./typehash_model.ts";

const RUNS = join(ROOT, "tests/typehash");

test("recomputes two recorded runs", () => {
  for (const run of ["rc2-1.txt", "rc2-2.txt"]) {
    const { result: bad, out } = capturing(() => check(join(RUNS, run)));
    expect(bad, out.toString()).toBe(0);
    expect(out.toString()).toContain("89 of 89 values match");
  }
});

test("parts agree with the Rattle port's pins", () => {
  // objectid(:a), and objectid(Int64): a name jl_init_types makes, build id 0
  // (crates/verne/base/src/hashing/tests.rt, src/objectid/tests.rt).
  expect(symhash("a")).toBe(0x6b037ee92f7ed6b0n);
  expect(new Model(new Map()).objectid(INT64)).toBe(121901828n);
  expect(bswap64(0x0102030405060708n)).toBe(0x0807060504030201n);
});

test("the generated table has the recorded build ids", () => {
  // crates/verne/types/src/build_ids.rt (tools/julia/build_ids.jl), against a run recorded apart from it.
  const text = readFileSync(join(ROOT, "crates/verne/types/src/build_ids.rt"), "utf8");
  const table = (name: string) => {
    const body = new RegExp(`pub const ${name}: \\[\\w+; \\d+\\] = \\[([^\\]]*)\\]`).exec(text)?.[1];
    if (body === undefined) throw new Error(`no table ${name}`);
    return body.split(",").map((x) => BigInt(x.trim()));
  };
  const [names, starts, lens, los] = ["MODULE_NAMES", "MODULE_STARTS", "MODULE_LENS", "BUILD_ID_LO"].map(table) as [bigint[], bigint[], bigint[], bigint[]];
  const ids = new Map<string, bigint>();
  starts.forEach((a, i) => {
    const bytes = names.slice(Number(a), Number(a) + Number(lens[i])).map(Number);
    ids.set(Buffer.from(bytes).toString("utf8"), los[i] as bigint);
  });
  const recorded = new Map<string, bigint>();
  for (const line of readFileSync(join(RUNS, "rc2-1.txt"), "utf8").split("\n")) {
    const w = line.split(/\s+/).filter((x) => x !== "");
    if (w[0] === "build_id" && w[1] !== "A") recorded.set(w[1] as string, BigInt(w[3] as string));
  }
  expect([...recorded.keys()].sort()).toEqual(["Base", "Base.Order", "Core", "Main"]);
  for (const [name, lo] of recorded) expect(ids.get(name), name).toBe(lo);
  expect(new Set(ids.values()).size).toBe(ids.size);
});

test("a wrong build id is caught", () => {
  const lines = readFileSync(join(RUNS, "rc2-1.txt"), "utf8").split("\n");
  if (lines.at(-1) === "") lines.pop();
  const broken = lines.map((l) => (l.startsWith("build_id Core") ? l.replace("0x833bf203df9caa52", "0x833bf203df9caa53") : l));
  const dir = mkdtempSync(join(tmpdir(), "typehash-"));
  try {
    const run = join(dir, "run.txt");
    writeFileSync(run, `${broken.join("\n")}\n`);
    expect(capturing(() => check(run)).result).toBeGreaterThan(0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
