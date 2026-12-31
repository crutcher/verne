import { describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  byCodePoint,
  type Case,
  candidates,
  counted,
  formatG,
  hex,
  Generators,
  limits,
  parseArgs,
  pyInt,
  namedLine,
  readRegressions,
  reuseKey,
  runDriver,
  showRefusals,
  showSubopen,
  showParts,
  showTally,
  shrink,
  slow,
  stopped,
  TOO_SLOW,
  verdicts,
} from "./difftest.ts";

const W = 1n << 64n;

const hexOf = (bytes: number[]) => Buffer.from(bytes).toString("hex");

describe("numbers as Python reads and writes them", () => {
  test("int with base 16 takes signs, prefixes and underscores", () => {
    expect(pyInt("1f", 16)).toBe(31n);
    expect(pyInt("-8000000000000000", 16)).toBe(-(1n << 63n));
    expect(pyInt("0x_1F", 16)).toBe(31n);
    expect(pyInt("00ff_ff", 16)).toBe(0xffffn);
    expect(() => pyInt("1__f", 16)).toThrow();
    expect(() => pyInt("g", 16)).toThrow();
    expect(pyInt(" +7 ")).toBe(7n);
  });

  test("format g", () => {
    expect([10, 0.5, 2.5, 1e-5, 123456, 1234567, 1 / 3, Infinity].map(formatG)).toEqual([
      "10", "0.5", "2.5", "1e-05", "123456", "1.23457e+06", "0.333333", "inf",
    ]);
  });

  test("strings order by code point", () => {
    expect(["\u{1f600}", "\uffff", "a"].sort(byCodePoint)).toEqual(["a", "\uffff", "\u{1f600}"]);
  });
});

describe("regressions", () => {
  test("operands are written as the driver reads them, comments dropped", () => {
    const text = "fsqrt 0000000000000001 0\r\n# a comment\n\nhashint -8000000000000000 BDD8  # typemin\nnop\n";
    expect(readRegressions(text).map((c) => c.line)).toEqual(["fsqrt 1 0", "hashint -8000000000000000 bdd8", "nop"]);
  });

  test("an operation with names takes its first operand by name, and keeps it so (#3113)", () => {
    const names = { call: () => ["+", "-", "BigFloat"] };
    expect(readRegressions("call :BigFloat 1 0 46\ncall 1 2 0 1 0 2\n", names).map((c) => c.line)).toEqual(["call 2 1 0 46", "call 1 2 0 1 0 2"]);
    expect(() => readRegressions("call :BigInt 1 0 46\n", names)).toThrow(/call has no :BigInt/);
    expect(() => readRegressions("seq :length 1\n", names)).toThrow(/seq takes no names/);
    expect(namedLine("call 2 1 0 46", names)).toBe("call :BigFloat 1 0 46");
    expect(namedLine("seq 2 1 0 46", names)).toBe("seq 2 1 0 46");
  });
});

describe("refusals", () => {
  const one = (line: string, got: string, want: string) => verdicts([line], [got], [want])[0];

  test("a type program may be refused after the same output", () => {
    expect(one("types 1", "Unsupported 41", "Int64 4142")).toBeNull();
    expect(one("types 1", "Unsupported 43", "Int64 4142")).not.toBeNull();
    expect(one("types 1", "MethodError 41", "Int64 4142")).not.toBeNull();
    expect(stopped("Unsupported", "Int64")).toBe(true);
  });

  test("a type program may be refused before it prints anything (#2482)", () => {
    // `-` is the drivers' mark for nothing printed: `println(typeof((1)::typeof(1)))` refused at once.
    expect(one("types 1", "Unsupported -", "nothing 496e7436340a")).toBeNull();
    expect(one("types 1", "Unsupported -", "nothing -")).toBeNull();
    expect(one("types 1", "nothing -", "nothing 496e7436340a")).not.toBeNull();
    expect(stopped("Unsupported -", "Int64 41")).toBe(true);
    expect(stopped("MethodError -", "Int64 41")).toBe(false);
  });

  test("other operations may not", () => {
    expect(one("run 1", "Unsupported 41", "Int64 4142")).not.toBeNull();
    expect(one("run 1", "refused", "Int64 4142")).toBeNull();
  });

  test("an evaluator behind an answer that refused is counted, and not compared (#3852)", () => {
    counted.parts = [];
    try {
      const got = ["i3 31 | reval ran eval refused", "i4 - | reval ran eval ran", "differs i1 - / refused / i1 - | reval refused eval ran"];
      expect(verdicts(["live 0 61", "live 0 62", "live 0 63"], got, ["i3 31", "i5 -", "i1 -"])).toEqual([
        null, ["i4 -", "i5 -"], ["differs i1 - / refused / i1 -", "i1 -"],
      ]);
      expect(showParts(counted.parts)).toBe("; live: reval refused 1 of 3, eval refused 1 of 3");
    } finally {
      counted.parts = [];
    }
    expect(showParts([])).toBe("");
  });

  test("Julia's open agrees with any answer", () => {
    expect(one("sub 1", "yes", "open")).toBeNull();
    expect(one("sub 1", "yes", "no")).toEqual(["yes", "no"]);
  });
});

describe("tally", () => {
  test("counts by operation and refusals by Julia", () => {
    counted.tally = new Map();
    try {
      verdicts(["sub 1", "sub 2", "sub 3", "sub 4", "meet 5"], ["yes", "refused", "refused", "no", "refused"], ["yes", "yes", "no", "yes", "Int64 1"]);
      expect(showTally(counted.tally)).toEqual([
        "  meet 1: 0 agree, 0 differ, 1 refused (Julia: Int64 1)",
        "  sub 4: 1 agree, 1 differ, 2 refused (Julia: no 1, yes 1)",
      ]);
    } finally {
      counted.tally = null;
    }
  });

  test("lists refusals by Julia's answer, decoded where it can be", () => {
    counted.tally = new Map();
    try {
      // (T1 where T1) <: Any
      verdicts([`subopen ${hexOf([1, 0, 80, 0xff, 0, 8])}`, "sub 2", "sub 3"], ["refused", "refused", "refused"], ["yes", "yes", "no"]);
      expect(showRefusals(counted.tally, "yes")).toEqual(["  sub (Julia: yes): sub 2", "  subopen (Julia: yes): T1 where T1  <:  Any"]);
      expect(showRefusals(counted.tally, "all").length).toBe(3);
    } finally {
      counted.tally = null;
    }
  });

  test("decodes open sides as the oracle reads them", () => {
    // (Tuple{T1, AbstractVector{U1} where U1==Int64} where T1<:Integer) <: (Tuple{Vararg{Any}})
    const a = [1, 1, 80, 115, 79, 96, 127, 0x22];
    const b = [0, 8, 0x30];
    expect(showSubopen(`subopen ${hexOf([...a, 0xff, ...b])}`)).toBe(
      "Tuple{T1, (AbstractVector{U1} where U1==Int64)} where T1<:Integer  <:  Tuple{Vararg{Any}}",
    );
    // A leading zero nibble dropped from the hex reads back.
    expect(showSubopen("subopen 10050ff0008")).toBe("T1 where T1  <:  Any");
    expect(showSubopen(`subopen ${hexOf([1, 0, 80])}`)).toBe("error: no 255 between the sides");
    expect(showSubopen(`subopen ${hexOf([3, 0xff, 0, 8])}`)).toBe("error  <:  Any");
    expect(showSubopen(`subopen ${hexOf([0, 0x12, 0x3, 0x10, 0xff, 0, 0x60])}`)).toBe("error  <:  error");
  });
});

describe("shrinking", () => {
  // A stand-in generator: a number of up to two limbs, each limb a choice.
  const make = async (streams: bigint[][]) =>
    streams.map((s) => {
      const used = [s[0] ?? 0n];
      const limbs = (used[0] as bigint) > 1n ? 1n : (used[0] as bigint);
      let n = 0n;
      for (let i = 0n; i <= limbs; i++) {
        const v = s[used.length] ?? 0n;
        used.push(v);
        n |= v << (64n * i);
      }
      return { n, stream: used };
    });

  test("a stand-in generator's number shrinks to the least of two limbs", async () => {
    const small = await shrink(make, async (cs) => cs.map((c) => c.n >= W), [1n, 0xdeadn, 0xbeefn]);
    expect((await make([small]))[0]?.n).toBe(W);
  });

  test("a passing stream is left alone", async () => {
    const stream = [0n, 1n, 3n, 0n];
    expect(await shrink(make, async (cs) => cs.map(() => false), stream)).toEqual(stream);
  });

  test("candidates delete runs and make choices smaller, each once", () => {
    const got = candidates([5n, 0n]);
    // difftest.py's candidates([5, 0]).
    expect(got).toEqual([[], [0n], [5n], [0n, 0n], [1n, 0n], [1n], [2n, 0n], [2n], [4n, 0n], [4n]]);
  });

  // Shrinking `nat`'s generated cases ends where difftest.py's shrink did.
  const operands = (c: Case) => c.line.split(" ").slice(1).map((w) => pyInt(w, 16));

  async function shrunk(op: string, bad: (args: bigint[]) => boolean, seed: bigint): Promise<string | undefined> {
    const gens = new Generators("nat", [op]);
    try {
      const first = (await gens.fuzz(500n, seed)).find((c) => bad(operands(c)));
      expect(first).toBeDefined();
      const small = await shrink((s) => gens.make(s), async (cs: Case[]) => cs.map((c) => bad(operands(c))), first?.stream ?? []);
      return (await gens.make([small]))[0]?.line;
    } finally {
      gens.close();
    }
  }

  test("shrinks to the least of two limbs", async () => {
    expect(await shrunk("add", ([a]) => (a as bigint) >= W, 1n)).toBe("add 10000000000000000 0");
  });

  test("shrinks a bound to an edge", async () => {
    // The first edge value above 1000 is 2^64 - 1, which takes fewer choices than 1001.
    expect(await shrunk("add", ([a]) => (a as bigint) > 1000n, 1n)).toBe(`add ${hex(W - 1n)} 0`);
  });

  test("finds a planted carry bug", async () => {
    // Multiplication that drops the carry out of the low limb: the least case has a product of two limbs,
    // the simplest edge values whose product carries.
    const wrong = (a: bigint, b: bigint) => {
      const low = (a % W) * (b % W);
      return a < W && b < W ? a * b - ((low >> 64n) << 64n) : a * b;
    };
    const bad = ([a, b]: bigint[]) => wrong(a as bigint, b as bigint) !== (a as bigint) * (b as bigint);
    expect(await shrunk("mul", bad, 3n)).toBe(`mul 2 ${hex(W - 1n)}`);
  });
});

describe("the driver", () => {
  test("a slow case is set apart, and the rest of its chunk answered", () => {
    const dir = mkdtempSync(join(tmpdir(), "difftest-"));
    const fake = join(dir, "driver");
    writeFileSync(fake, '#!/bin/sh\nwhile read -r op x; do\n  if [ "$op" = slow ]; then sleep 30; fi\n  echo "$op $x"\ndone\n');
    chmodSync(fake, 0o755);
    const saved = { ...limits };
    Object.assign(limits, { chunkPatience: 2, casePatience: 1, chunk: 3 });
    try {
      const start = performance.now();
      expect(runDriver(fake, ["a 1", "b 2", "slow 3", "c 4", "d 5"])).toEqual(["a 1", "b 2", TOO_SLOW, "c 4", "d 5"]);
      expect(performance.now() - start).toBeLessThan(20_000);
      expect(slow([TOO_SLOW, "x"])).toBe(true);
      expect(slow(["1", "2"])).toBe(false);
      expect(slow(null)).toBe(false);
    } finally {
      Object.assign(limits, saved);
      rmSync(dir, { recursive: true });
    }
  }, 30_000);
});

describe("arguments", () => {
  const crates = ["nat", "types"];

  test("defaults, abbreviations and --only's list", () => {
    const args = parseArgs(["nat", "--fu=20", "--only", "mul", "add", "--no-b", "--seed", "007"], crates);
    expect(args).toMatchObject({ crate: "nat", fuzz: 20n, seed: 7n, only: ["mul", "add"], noBuild: true, chunk: 200n, timeout: 60, caseTimeout: 10 });
    expect(parseArgs(["nat", "--chunk", "20000"], crates)).toMatchObject({ chunk: 20000n });
  });

  test("errors as argparse words them", () => {
    expect(() => parseArgs(["rust"], crates)).toThrow("argument crate: invalid choice: 'rust' (choose from 'nat', 'types')");
    expect(() => parseArgs(["nat", "--fuzz", "x"], crates)).toThrow("argument --fuzz: invalid int value: 'x'");
    expect(() => parseArgs(["nat", "--chunk", "1.5"], crates)).toThrow("argument --chunk: invalid int value: '1.5'");
    expect(() => parseArgs([], crates)).toThrow("the following arguments are required: crate");
  });
});

describe("reuse (#2253)", () => {
  test("--reuse is off unless asked for", () => {
    expect(parseArgs(["nat"], ["nat"])).toMatchObject({ reuse: false });
    expect(parseArgs(["nat", "--reuse"], ["nat"])).toMatchObject({ reuse: true });
  });

  test("a run's key follows its cases, its driver and its limits, and nothing else of the command", () => {
    const dir = mkdtempSync(join(tmpdir(), "difftest-reuse-"));
    try {
      const binary = join(dir, "driver");
      writeFileSync(binary, "one");
      const spec = { driver: "//x:driver", binary, ops: ["add"] };
      const key = (regressions: string[], generated: string[], caseTimeout = 10) => reuseKey("nat", spec, regressions, generated, caseTimeout).digest();
      const base = key(["add 1 2"], ["add 3 4", "mul 5 6"]);
      expect(key(["add 1 2"], ["add 3 4", "mul 5 6"])).toBe(base);
      // A case changed, dropped, or moved between the regressions and the generated ones.
      expect(key(["add 1 2"], ["add 3 4", "mul 5 7"])).not.toBe(base);
      expect(key(["add 1 2"], ["add 3 4"])).not.toBe(base);
      expect(key(["add 1 2", "add 3 4"], ["mul 5 6"])).not.toBe(base);
      // The order they are sent in.
      expect(key(["add 1 2"], ["mul 5 6", "add 3 4"])).not.toBe(base);
      // What makes a case too slow.
      expect(key(["add 1 2"], ["add 3 4", "mul 5 6"], 5)).not.toBe(base);
      // The driver's bytes: rebuilt to something else, or not built.
      writeFileSync(binary, "two");
      expect(key(["add 1 2"], ["add 3 4", "mul 5 6"])).not.toBe(base);
      rmSync(binary);
      expect(key(["add 1 2"], ["add 3 4", "mul 5 6"])).not.toBe(base);
      writeFileSync(binary, "one");
      expect(key(["add 1 2"], ["add 3 4", "mul 5 6"])).toBe(base);
      // Another crate has another oracle and directory.
      expect(reuseKey("bigint", spec, ["add 1 2"], ["add 3 4", "mul 5 6"], 10).digest()).not.toBe(base);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  test("a key names each input, so that a miss can say which changed", () => {
    const spec = { driver: "//x:driver", binary: "bazel-bin/no/such/driver", ops: [] };
    const parts = [...reuseKey("nat", spec, [], [], 10).parts.keys()].sort();
    expect(parts).toEqual(["bun", "case timeout", "crate", "crate directory", "driver", "engine", "generated cases", "julia", "julia environment", "oracle", "regressions"]);
  });
});
