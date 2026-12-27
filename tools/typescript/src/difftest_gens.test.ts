import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cratePath } from "../lib/crate_dirs.ts";
import { Choices, EDGES, GENERATORS as COMMON } from "../lib/difftest_gens/common.ts";
import { CRATES, fuzz, GENERATORS, line, made, Program } from "../lib/difftest_gens/index.ts";
import { genSubenvProgram, genValueProgram } from "../lib/difftest_gens/types.ts";
import { PyRandom } from "../lib/pyrandom.ts";
import { ROOT } from "../lib/toolkit.ts";

// The TypeScript generators (#1971): their tables, their constants, and their draws, which must be
// Python's draw for draw.

const read = (path: string) => readFileSync(join(ROOT, path), "utf8");
const stream = (text: string) => (text ? text.split(" ").map((w) => BigInt(`0x${w}`)) : []);
const hex = (s: bigint[]) => s.map((v) => v.toString(16)).join(" ");

// Driver operations that difftest doesn't run.
// `unicode`'s `runs` is tools/shell/unicode_check.sh's, which compares every code point (#1452); lower's
// `ir` is ir_parity.ts's (#368), and `premises` checks the store premises a run leaves (#1313), with no oracle.
const NOT_DIFFTESTED: Record<string, string[]> = { unicode: ["runs"], lower: ["premises", "ir"] };

describe("tables", () => {
  test("each ported crate's operations are its oracle's and its driver's", () => {
    for (const [crate, spec] of Object.entries(CRATES)) {
      const skip = new Set(NOT_DIFFTESTED[crate] ?? []);
      const julia = new Set([...read(`tools/julia/difftest/${crate}.jl`).matchAll(/^\s*"(\w+)" =>/gm)].map((m) => m[1] as string).filter((o) => !skip.has(o)));
      const driverSrc = read(`${(spec.driver.split(":")[0] ?? "").replace(/^\/+/, "")}/src/main.rt`);
      const driver = new Set([...driverSrc.matchAll(/op(?: == |, )b"(\w+)"/g)].map((m) => m[1] as string).filter((o) => !skip.has(o)));
      const ops = Object.keys(spec.ops).sort();
      expect(ops, `${crate}: its module and ${crate}.jl`).toEqual([...julia].sort());
      expect(ops, `${crate}: its module and the driver`).toEqual([...driver].sort());
      for (const [op, kinds] of Object.entries(spec.ops)) for (const k of kinds) expect(GENERATORS[k], `${crate}'s ${op}: ${k}`).toBeDefined();
    }
  });

  test("the edges and the limit are crates/rattle/check's", () => {
    const source = read(`${cratePath("check")}/src/lib.rt`);
    const block = source.slice(source.indexOf("const EDGES"));
    const body = block.slice(block.indexOf("= [") + 3, block.indexOf("];"));
    const edges = [...body.matchAll(/0x[0-9a-f_]+|\d+/g)].map((m) => BigInt(m[0].replace(/_/g, "")));
    expect(edges).toEqual(EDGES);
    expect(Number(/const LIMIT: usize = (\d+);/.exec(source)?.[1])).toBe(Choices.LIMIT);
  });

  test("genNat draws the mix of crates/math/nat/testing's nats()", () => {
    const source = read(`${cratePath("nat")}/testing/src/lib.rt`);
    const k = (name: string) => Number(new RegExp(`pub const ${name}: \\w+ = (\\d+);`).exec(source)?.[1]);
    const gen = read("tools/typescript/lib/difftest_gens/common.ts");
    expect(gen).toContain(`const average = c.draw(${k("LONG_ONE_IN") - 1}) === ${k("LONG_ONE_IN") - 1}n ? ${k("LONG_AVERAGE_LIMBS")} : ${k("AVERAGE_LIMBS")};`);
    expect(gen).toContain(`while (k < ${k("MAX_LIMBS")}n && more(c, average))`);
  });
});

describe("draws", () => {
  test("each ported crate's cases and streams at seed 1", () => {
    // The first 100 cases of `difftest_cases.py CRATE`'s `fuzz 100 1`, before CRATE.py went (and with
    // it, #1995, the case server). Updated subenv and wdispatch for #1485 with the same streams.
    for (const [crate, spec] of Object.entries(CRATES)) {
      const want = read(`tools/typescript/src/difftest_gens_testdata/${crate}_seed1.txt`).trimEnd().split("\n");
      const ops = Object.keys(spec.ops).sort();
      const got = fuzz(spec, ops, 100n, new PyRandom(1n)).map((c) => `${c.line}\t${hex(c.stream)}`);
      expect(got, crate).toEqual(want);
      // A stream replays to its case.
      for (const row of want.slice(0, 20)) {
        const [line, s] = row.split("\t");
        expect(made(spec, ops, new Choices(stream(s ?? ""))).line, crate).toBe(line as string);
      }
    }
  });

  test("subenv can draw both unions that gave the wrong static parameters (#1485)", () => {
    const draw = (s: string) => genSubenvProgram(new Choices(stream(s))).hex();
    expect(draw("1 0 0 1 1 1 0 1 0 1 1 1 0 0 1 2 1 0 5 7 1")).toBe("020000000022ff025051135122");
    expect(draw("1 0 0 1 1 1 4 1 5 1 1 1 0 0 5 1 2 2 1")).toBe("020000044222ff5051125060511222");
  });

  test("the common generators draw as their Python copies did", () => {
    // Each generator's first 300 values and streams at seeds 1 and 7, a line each (`VALUE\tSTREAM`, in
    // hex), hashed: digests of what `difftest_cases.py`'s `gen NAME 300 SEED` printed before Python's
    // generators went (#1995).
    const pinned = read("tools/typescript/src/difftest_gens_testdata/common_gen.txt").trimEnd().split("\n");
    expect(pinned.map((row) => row.split(" ")[0]).filter((n, i, all) => all.indexOf(n) === i)).toEqual(Object.keys(COMMON));
    for (const row of pinned) {
      const [name, seed, count, digest] = row.split(" ") as [string, string, string, string];
      const rng = new PyRandom(BigInt(seed));
      let text = "";
      for (let i = 0; i < Number(count); i++) {
        const c = new Choices(null, rng);
        const v = (COMMON[name] as (c: Choices) => bigint)(c);
        text += `${v.toString(16)}\t${hex(c.made)}\n`;
      }
      expect(new Bun.CryptoHasher("sha256").update(text).digest("hex"), `${name} at seed ${seed}`).toBe(digest);
    }
  });

  test("a program keeps its leading zeros", () => {
    // #1657: a program is written byte by byte, so a leading `Int64` (byte 0) reaches the driver.
    expect(line("thash", [new Program([0, 3])])).toBe("thash 0003");
    expect(line("add", [0x1fn, 2n])).toBe("add 1f 2");
    expect(() => new Program([256])).toThrow("ValueError");
  });

  test("value programs may start with byte 0", () => {
    const rng = new PyRandom(1n);
    const firsts = new Set(Array.from({ length: 200 }, () => genValueProgram(new Choices(null, rng)).bytes[0]));
    expect(firsts.has(0)).toBe(true);
  });

  test("a replayed choice is cut to its bound, and past the end is 0", () => {
    const c = new Choices([5n, 9n]);
    expect([c.draw(7), c.draw(3), c.draw(3)]).toEqual([5n, 3n, 0n]);
    expect(c.made).toEqual([5n, 3n, 0n]);
  });
});
