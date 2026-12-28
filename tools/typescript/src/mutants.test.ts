/**
 * Tests of lib/mutants.ts's mutant maker and records, with no build (ported from
 * tools/python/mutants_test.py, #829).
 */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import {
  allMutants,
  type Env,
  blamesTheHead,
  blobOf,
  changedCrates,
  changedPaths,
  classify,
  codeLines,
  commitSeed,
  compareMutants,
  crateSources,
  entry,
  Known,
  libraryDirs,
  libraryOf,
  mainsSurvivor,
  type Mutant,
  mutantsOf,
  pick,
  readKnown,
  readStamp,
  roundRobin,
  staleKnown,
  stampLine,
  UNREAD,
  RATES,
  ratesSummary,
  sampleChanged,
  type Verdict,
  WARNING,
  type SampleArgs,
} from "../lib/mutants.ts";
import { main } from "./mutants.ts";
import { Exit, pyStrip } from "../lib/toolkit.ts";

const SOURCE = `//! A crate.
use core::marker::Model;

/// Adds one.
pub fn inc(x: u64) -> u64
    requires { x < 10 }
    ensures { result ≡ x + 1 }
{
    // a comment, x < 3
    let y = x + 1;
    total += y;
    y
}

fn short(a: bool) -> bool {
    !a && true
}

#[cfg(test)]
mod tests {
    fn t() {
        assert!(1 < 2);
    }
}
`;

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "mutants-test-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** Writes each file (relative to `root`), making its folders. */
function write(root: string, files: Record<string, string>): void {
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), text);
  }
}

const strippedAt = (lines: string[], idx: number[]) => idx.map((i) => pyStrip(lines[i] ?? ""));
const pairs = (made: [string, string][]) => new Set(made.map(([n, l]) => `${n}|${pyStrip(l)}`));

// --- the mutant maker

test("only bodies change", () => {
  const lines = SOURCE.split("\n");
  expect(new Set(strippedAt(lines, codeLines(lines)))).toEqual(new Set(["let y = x + 1;", "total += y;", "y", "!a && true"]));
});

test("a test attribute covers its item only", () => {
  // lexer's bytes.rt: a `#[cfg(test)] use` near the top hid every function below it, and an inline
  // `#[test]` function was mutated.
  const lines = `#[cfg(test)]
use expect::prove_true;

pub fn a(x: u64) -> bool
{
    x < 3
}

#[test]
#[partial]
fn t() {
    prove_true!(a(1) == true);
}

pub fn b(x: u64) -> bool {
    x > 4
}

#[cfg(test)]
mod inline
{
    fn u() {
        let z = 1 + 2;
    }
}

pub fn c(x: u64) -> u64 {
    x + 1
}
`.split("\n");
  expect(strippedAt(lines, codeLines(lines))).toEqual(["x < 3", "x > 4", "x + 1"]);
});

test("one function", () => {
  const lines = SOURCE.split("\n");
  expect(strippedAt(lines, codeLines(lines, "short"))).toEqual(["!a && true"]);
});

test("operators", () => {
  expect(pairs(mutantsOf("    let y = x + 1;"))).toEqual(new Set(["plus-to-minus|let y = x - 1;", "literal-plus-one|let y = x + 2;"]));
  expect(pairs(mutantsOf("    !a && true"))).toEqual(new Set(["and-to-or|!a || true", "drop-not|a && true", "true-to-false|!a && false"]));
});

test("statements are deleted but not bindings", () => {
  expect(mutantsOf("    total += y;")).toContainEqual(["delete-statement", "    // total += y;"]);
  expect(mutantsOf("    let y = x + 1;").map(([n]) => n)).not.toContain("delete-statement");
  // A word that only starts with `let` is no binding.
  expect(mutantsOf("    letter(x);").map(([n]) => n)).toContain("delete-statement");
});

test("shifts are not comparisons", () => {
  expect(mutantsOf("    a << b").map(([n]) => n)).toEqual(["shl-to-shr"]);
});

test("every mutant differs", () => {
  const lines = SOURCE.split("\n");
  for (const [i, , line] of allMutants(lines)) expect(line).not.toBe(lines[i] ?? "");
});

test("Unicode as Python's patterns know it", () => {
  // `\b` and `\w` know letters past ASCII (`é`), `\s` knows U+00A0, `\d` knows other scripts' digits.
  expect(mutantsOf("    étrue").map(([n]) => n)).toEqual([]);
  expect(mutantsOf("    a\u00a0<\u00a0b")).toEqual([["lt-to-le", "    a\u00a0<=\u00a0b"]]);
  expect(mutantsOf("    x9")).toEqual([]);
  expect(mutantsOf("    f(\u0663)")).toEqual([["literal-plus-one", "    f(4)"]]);
  expect(mutantsOf("    f(12345678901234567890)")).toEqual([["literal-plus-one", "    f(12345678901234567891)"]]);
});

// --- known survivors

test("reads operator, line and reason", () => {
  write(dir, { "x.txt": "# a comment\n\nlt-to-le | return a <= b; | reached only when a != b\n" });
  expect(readKnown(join(dir, "x.txt"))).toEqual(new Map([[entry("lt-to-le", "return a <= b;"), "reached only when a != b"]]));
});

test("a changed line may hold the separator", () => {
  write(dir, { "x.txt": "literal-plus-one | f(a | (p == 8), b) | p is never 8\n" });
  expect(readKnown(join(dir, "x.txt"))).toEqual(new Map([[entry("literal-plus-one", "f(a | (p == 8), b)"), "p is never 8"]]));
});

test("a malformed line is an error", () => {
  const path = join(dir, "x.txt");
  write(dir, { "x.txt": "lt-to-le | return a <= b;\n" });
  expect(() => readKnown(path)).toThrow(`error: ${path}:1: expected \`operator | changed line | why\``);
  write(dir, { "x.txt": "no-such-operator | return a <= b; | why\n" });
  expect(() => readKnown(path)).toThrow(`error: ${path}:1: no operator is named \`no-such-operator\``);
  write(dir, { "x.txt": "lt-to-le | \n" });
  expect(() => readKnown(path)).toThrow(Exit);
});

test("stale entries are found", () => {
  const known = new Map([
    [entry("plus-to-minus", "let y = x - 1;"), "fine"],
    [entry("plus-to-minus", "let z = 9;"), "gone"],
  ]);
  expect(staleKnown(known, [SOURCE.split("\n")])).toEqual([["plus-to-minus", "let z = 9;"]]);
});

test("an entry matches in any file", () => {
  const other = "fn f(z: u64) -> u64 {\n    let z = 8 + 1;\n    z\n}".split("\n");
  const known = new Map([
    [entry("plus-to-minus", "let z = 8 - 1;"), "fine"],
    [entry("plus-to-minus", "let y = x - 1;"), "fine"],
  ]);
  expect(staleKnown(known, [SOURCE.split("\n"), other])).toEqual([]);
});

test("a crate is every source but tests", () => {
  write(dir, { "src/lib.rt": "", "src/tests.rt": "", "src/text.rt": "", "src/inner/deep.rt": "" });
  const src = join(dir, "src");
  expect(crateSources(dir).map((p) => relative(src, p))).toEqual(["inner/deep.rt", "lib.rt", "text.rt"]);
  expect(crateSources(dir, ["text.rt"])).toEqual([join(src, "text.rt")]);
});

test("a test module in its own file is left alone", () => {
  // lower's lib.rt declares `#[cfg(test)] mod lower_tests;`: the file's `#[cfg(test)]` is in lib.rt.
  write(dir, {
    "src/lib.rt": "mod deep;\n#[cfg(test)]\nmod lower_tests;\nmod plain;\n",
    "src/lower_tests.rt": "",
    "src/plain.rt": "",
    "src/deep.rt": "#[cfg(test)]\n  pub(crate) mod inner_tests;\n",
    "src/deep/inner_tests/mod.rt": "",
    "src/deep/inner_tests/more.rt": "",
    "src/deep/kept.rt": "",
  });
  const src = join(dir, "src");
  expect(crateSources(dir).map((p) => relative(src, p))).toEqual(["deep/kept.rt", "deep.rt", "lib.rt", "plain.rt"]);
  // Named, it is mutated still.
  expect(crateSources(dir, ["lower_tests.rt"])).toEqual([join(src, "lower_tests.rt")]);
});

test("a missing file lists nothing", () => {
  expect(readKnown("/nonexistent/x.txt")).toEqual(new Map());
});

// --- per-file records (#1710): tests/mutants/NAME/FILE.txt, each stamped with the commit it ran at

const ONE = "pub fn inc(x: u64) -> u64\n{\n    let y = x + 1;\n    y\n}\n";
const TWO = "pub fn dec(x: u64) -> u64\n{\n    let y = x - 1;\n    y\n}\n";

/** A root with crate g/c (src/lib.rt and src/inner/two.rt), committed. */
function scratch(): { root: string; crate: string } {
  write(dir, { "crates/g/c/src/lib.rt": ONE, "crates/g/c/src/inner/two.rt": TWO });
  mkdirSync(join(dir, "tests/mutants"), { recursive: true });
  for (const args of [["init", "-q"], ["add", "."], ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x"]]) {
    spawnSync("git", args, { cwd: dir });
  }
  return { root: dir, crate: join(dir, "crates/g/c") };
}

test("the blob is git's", () => {
  const { root, crate } = scratch();
  const done = spawnSync("git", ["hash-object", "crates/g/c/src/lib.rt"], { cwd: root, encoding: "utf8" });
  expect(blobOf(join(crate, "src/lib.rt"))).toBe(done.stdout.trim());
});

test("a stamp reads back", () => {
  const counts = { mutants: 9, killed: 7, survived: 1, timeout: 1 };
  write(dir, { "x.txt": `# a comment\n${stampLine("a".repeat(40), "b".repeat(40), counts)}\n` });
  expect(readStamp(join(dir, "x.txt"))).toEqual({ commit: "a".repeat(40), blob: "b".repeat(40), ...counts });
  write(dir, { "x.txt": "# no stamp\n" });
  expect(readStamp(join(dir, "x.txt"))).toBeNull();
});

test("an unread why is refused, unless a per-file record's", () => {
  write(dir, { "x.txt": `lt-to-le | return a <= b; | ${UNREAD}\n` });
  expect(() => readKnown(join(dir, "x.txt"))).toThrow(`is still ${UNREAD}`);
  expect(readKnown(join(dir, "x.txt"), true).get(entry("lt-to-le", "return a <= b;"))).toBe(UNREAD);
});

test("an entry matches only in its file", () => {
  const { root, crate } = scratch();
  write(root, { "tests/mutants/c/lib.txt": "plus-to-minus | let y = x - 1; | why\n" });
  const known = Known.load(root, "c", crate);
  expect(known.lists(join(crate, "src/lib.rt"), "plus-to-minus", "let y = x - 1;")).toBe(true);
  expect(known.lists(join(crate, "src/inner/two.rt"), "plus-to-minus", "let y = x - 1;")).toBe(false);
  expect(known.pathFor(join(crate, "src/lib.rt"))).toBe(join(root, "tests/mutants/c/lib.txt"));
  expect(known.size).toBe(1);
  // The crate's one record matches anywhere, as before.
  const whole = new Known(join(root, "tests/mutants/c.txt"), new Map([[entry("plus-to-minus", "let y = x - 1;"), "why"]]));
  expect(whole.lists(join(crate, "src/inner/two.rt"), "plus-to-minus", "let y = x - 1;")).toBe(true);
});

test("both kinds of record is an error", () => {
  const { root, crate } = scratch();
  write(root, { "tests/mutants/c.txt": "", "tests/mutants/c/lib.txt": "" });
  expect(() => Known.load(root, "c", crate)).toThrow("error: c has both tests/mutants/c.txt and tests/mutants/c/: keep one");
});

// --- presubmit's sample (#117): which crates, which mutants, and what fails

const DIRS = new Map([
  ["nat", "crates/math/nat"],
  ["bigint", "crates/math/bigint"],
  ["show", "crates/rattle/show"],
]);

test("a crate changes with any file under it", () => {
  const paths = ["crates/math/nat/src/lib.rt", "crates/math/nat/laws/src/lib.rt", "crates/rattle/show/README.md", "tools/typescript/src/mutants.ts"];
  expect(changedCrates(paths, DIRS)).toEqual(["nat", "show"]);
});

test("a known-survivors file changes its crate", () => {
  expect(changedCrates(["tests/mutants/bigint.txt"], DIRS)).toEqual(["bigint"]);
  expect(changedCrates(["tests/mutants/nat/inner/div.txt"], DIRS)).toEqual(["nat"]);
  expect(changedCrates(["tests/mutants/gone.txt", "tests/mutants/README.md"], DIRS)).toEqual([]);
});

test("a prefix is not a directory", () => {
  expect(changedCrates(["crates/math/natural/src/lib.rt", "crates/math/nat"], DIRS)).toEqual([]);
});

test("a nested library takes its own files", () => {
  // #1709: a change under crates/verne/syntax/matchers is syntax_matchers', not syntax's, once the nested
  // library is in the map; the rest of syntax is still syntax's.
  const dirs = new Map([
    ["syntax", "crates/verne/syntax"],
    ["syntax_matchers", "crates/verne/syntax/matchers"],
  ]);
  expect(changedCrates(["crates/verne/syntax/matchers/src/lib.rt"], dirs)).toEqual(["syntax_matchers"]);
  expect(changedCrates(["crates/verne/syntax/src/lib.rt"], dirs)).toEqual(["syntax"]);
  expect(changedCrates(["tests/mutants/syntax_matchers.txt"], dirs)).toEqual(["syntax_matchers"]);
  // Without it (no recorded run yet), the crate around it takes the change.
  expect(changedCrates(["crates/verne/syntax/matchers/src/lib.rt"], new Map([["syntax", "crates/verne/syntax"]]))).toEqual(["syntax"]);
});

test("a nested library is found by name or path", () => {
  const dirs = libraryDirs();
  expect(dirs.get("syntax_matchers")).toBe("crates/verne/syntax/matchers");
  expect(libraryOf("crates/verne/syntax/matchers/", dirs)).toBe("syntax_matchers");
  expect(libraryOf("nat", dirs)).toBe("nat");
  // A name that several packages share (`laws`) names none of them.
  expect(dirs.has("laws")).toBe(false);
  expect(() => libraryOf("no_such", dirs)).toThrow("error: no library named no_such");
});

test("the seed is the commit's", () => {
  expect(commitSeed(`cba0d8e8${"0".repeat(32)}`)).toBe(0xcba0d8e8);
  expect(commitSeed(`cba0d8e8${"f".repeat(32)}`)).toBe(commitSeed(`cba0d8e8${"0".repeat(32)}`));
});

const numbered = (n: number): Mutant[] => Array.from({ length: n }, (_, i) => ({ path: "/r/a.rt", i, op: "op", line: String(i) }));

test("a sample is reproducible, in source order, and Python's", () => {
  const mutants = numbered(100);
  const a = pick(mutants, 4, 0xcba0d8e8, compareMutants);
  expect(a).toEqual(pick(mutants, 4, 0xcba0d8e8, compareMutants));
  expect(a.length).toBe(4);
  expect(a).toEqual([...a].sort(compareMutants));
  expect(a).not.toEqual(pick(mutants, 4, 0xb162dac5, compareMutants));
  // Python: sorted(random.Random(0xcba0d8e8).sample(range(100), 4))
  expect(a.map((m) => m.i)).toEqual([13, 23, 36, 69]);
});

test("a small crate is sampled whole", () => {
  const mutants = numbered(3);
  expect(pick(mutants, 4, 7, compareMutants)).toEqual(mutants);
});

test("mutants sort as Python's tuples do: paths part by part", () => {
  const m = (path: string, i: number): Mutant => ({ path, i, op: "op", line: "" });
  const sorted = [m("/r/a-b/x.rt", 0), m("/r/a/y.rt", 2), m("/r/a/y.rt", 1)].sort(compareMutants);
  expect(sorted.map((x) => `${x.path}:${x.i}`)).toEqual(["/r/a/y.rt:1", "/r/a/y.rt:2", "/r/a-b/x.rt:0"]);
});

test("only an unlisted survivor survives", () => {
  expect(classify("survived", false)).toEqual(["survived", false]);
  expect(classify("survived", true)).toEqual(["equivalent", false]);
  expect(classify("killed", true)).toEqual(["killed", true]);
  expect(classify("killed", false)).toEqual(["killed", false]);
  expect(classify("timeout", true)).toEqual(["timeout", false]);
});

test("the crates take turns", () => {
  // #2502: every crate's first, then every crate's second; a crate whose draw is done drops out.
  expect(
    roundRobin([
      ["a", ["a0", "a1", "a2", "a3"]],
      ["b", ["b0", "b1"]],
      ["c", ["c0"]],
    ]),
  ).toEqual([
    ["a", 0, "a0"],
    ["b", 0, "b0"],
    ["c", 0, "c0"],
    ["a", 1, "a1"],
    ["b", 1, "b1"],
    ["a", 2, "a2"],
    ["a", 3, "a3"],
  ]);
  expect(roundRobin([])).toEqual([]);
});

// --- which files are the head's own (#2014): main squash-merges, so a head's merge base falls behind

function git(root: string, ...args: string[]): string {
  const done = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: root, encoding: "utf8" });
  if (done.status !== 0) throw new Error(done.stderr);
  return done.stdout.trim();
}

function commit(root: string, files: Record<string, string>, message: string): void {
  write(root, files);
  git(root, "add", "-A");
  git(root, "commit", "-qm", message);
}

/**
 * main at M0, then three layers A, B, C on one branch, each squash-merged into main in turn (as the merge
 * queue lands a batch), then the head's own layer D on C. The head's merge base with main is still M0,
 * three squash merges behind.
 */
function repo(): string {
  const root = dir;
  git(root, "init", "-q", "-b", "main");
  commit(
    root,
    {
      "crates/math/bigint/src/lib.rt": "b0\n",
      "crates/math/nat/src/lib.rt": "n0\n",
      "crates/rattle/show/src/lib.rt": "s0\n",
      "crates/verne/eval/src/lib.rt": "e0\n",
    },
    "M0",
  );
  git(root, "switch", "-qc", "batch");
  const layers: Record<string, string>[] = [{ "crates/math/bigint/src/lib.rt": "b1\n" }, { "crates/math/nat/src/lib.rt": "n1\n" }, { "crates/math/bigint/src/lib.rt": "b2\n", "crates/math/nat/README.md": "nat\n" }];
  layers.forEach((files, n) => commit(root, files, `layer ${n}`));
  commit(root, { "crates/rattle/show/src/lib.rt": "s1\n" }, "the head's own layer");
  git(root, "switch", "-q", "main");
  layers.forEach((files, n) => commit(root, files, `squash of layer ${n}`));
  git(root, "switch", "-q", "batch");
  return root;
}

test("a head three squash merges behind picks only its own crates", () => {
  const root = repo();
  const paths = changedPaths(root, "main");
  expect(paths).toEqual(["crates/rattle/show/src/lib.rt"]);
  expect(changedCrates(paths, DIRS)).toEqual(["show"]);
  // The merge base's diff, as before #2014, takes every squashed layer as the head's.
  const base = git(root, "merge-base", "main", "HEAD");
  const old = git(root, "diff", "--name-only", base, "HEAD").split(/\s+/);
  expect(changedCrates(old, DIRS)).toEqual(["bigint", "nat", "show"]);
});

test("files main gained since are not the head's", () => {
  const root = repo();
  git(root, "switch", "-q", "main");
  commit(root, { "crates/verne/eval/src/lib.rt": "e1\n" }, "main moves on");
  git(root, "switch", "-q", "batch");
  expect(changedPaths(root, "main")).toEqual(["crates/rattle/show/src/lib.rt"]);
});

test("a file both change is the head's", () => {
  const root = repo();
  commit(root, { "crates/math/bigint/src/lib.rt": "b3\n" }, "the head changes bigint again");
  expect(changedPaths(root, "main")).toEqual(["crates/math/bigint/src/lib.rt", "crates/rattle/show/src/lib.rt"]);
});

// --- a survivor main has too (#2014): its file is as main has it, and nothing else the head changes in
// the crate can let it survive

const sides = (texts: Record<string, [string | null, string | null]>) => (path: string) => texts[path] ?? ["", ""];

test("what blames the head", () => {
  const plain = sides({});
  for (const path of [
    "crates/math/nat/specs/Nat.antt",
    "tests/mutants/nat.txt",
    "tests/mutants/nat/lib.txt",
    "crates/math/nat/BUILD.bazel",
    "crates/verne/lower/src/lower_tests.rt",
    "crates/math/nat/src/tests.rt",
  ]) {
    expect(blamesTheHead(path, plain)).toBe(true);
  }
  for (const path of ["crates/math/nat/proofs/Div.antt", "crates/math/nat/lemmas/Le.antt", "crates/math/nat/README.md", "crates/math/nat/src/div.rt"]) {
    expect(blamesTheHead(path, plain)).toBe(false);
  }
  // A source file with tests in it, on either side: a deleted test could let a mutant survive.
  const div = "crates/math/nat/src/div.rt";
  for (const texts of [["#[cfg(test)]\nmod t {}\n", "fn f() {}\n"], ["fn f() {}\n", "#[test]\nfn t() {}\n"]] as [string, string][]) {
    expect(blamesTheHead(div, sides({ [div]: texts }))).toBe(true);
  }
  expect(blamesTheHead("crates/math/nat/src/gone.rt", sides({ "crates/math/nat/src/gone.rt": [null, null] }))).toBe(false);
});

test("main's survivor", () => {
  const plain = sides({});
  const lib = "crates/math/nat/src/lib.rt";
  expect(mainsSurvivor(lib, new Set(["crates/math/nat/proofs/Div.antt", "crates/math/nat/src/div.rt"]), plain)).toBe(true);
  expect(mainsSurvivor(lib, new Set([lib]), plain)).toBe(false);
  expect(mainsSurvivor(lib, new Set(["crates/math/nat/proofs/Div.antt", "crates/math/nat/specs/Nat.antt"]), plain)).toBe(false);
  expect(mainsSurvivor(lib, new Set(["tests/mutants/nat.txt"]), plain)).toBe(false);
});

// --- the command line on per-file records, in a scratch root, each mutant's build giving one verdict

/** An Env for a scratch root whose libraries are `dirs`; nothing reaches Bazel. Output goes to `lines`. */
function scratchEnv(root: string, dirs: Map<string, string>, lines: string[], over: Partial<Env> = {}): Env {
  return {
    root,
    libraryDirs: () => dirs,
    crateDirs: () => dirs,
    label: (name) => `//${dirs.get(name)}:${name}`,
    crateTests: () => [],
    build: async () => "survived",
    warm: async () => null,
    interrupted: () => null,
    changedPaths: () => [],
    textAt: () => "fn f() {}\n",
    headCommit: () => "ab".repeat(20),
    clock: () => performance.now() / 1000,
    now: () => new Date(),
    out: (line) => lines.push(line),
    ...over,
  };
}

/** `main(argv)` in the scratch crate g/c, the build as it is passing and each mutant's giving `build`. */
async function runMain(root: string, argv: string[], build: Verdict = "survived"): Promise<[number, string]> {
  const lines: string[] = [];
  let first = true;
  const env = scratchEnv(root, new Map([["c", "crates/g/c"]]), lines, {
    build: async () => {
      const v = first ? "survived" : build;
      first = false;
      return v;
    },
  });
  const code = await main(argv, env);
  return [code, lines.join("\n")];
}

const head = (root: string) => spawnSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).stdout.trim();

test("record stamps each file and writes unread survivors", async () => {
  const { root, crate } = scratch();
  // Every mutant survives: lib.rt's two are written UNREAD, and the run isn't done.
  let [code, out] = await runMain(root, ["c", "--file", "lib.rt", "--all", "--record"]);
  expect(code).toBe(1);
  const path = join(root, "tests/mutants/c/lib.txt");
  expect(readStamp(path)).toEqual({ commit: head(root), blob: blobOf(join(crate, "src/lib.rt")), mutants: 2, killed: 0, survived: 2, timeout: 0 });
  const text = readFileSync(path, "utf8");
  expect(text).toContain(`plus-to-minus | let y = x - 1; | ${UNREAD}`);
  expect(text.split("\n")[0]).toBe("# Mutants of crates/g/c/src/lib.rt that survive because they mean the same as the original (tools/typescript/src/mutants.ts, #1710).");
  expect(existsSync(join(root, "tests/mutants/c/inner/two.txt"))).toBe(false);
  // --check-known (presubmit) refuses it until it is read.
  [code, out] = await runMain(root, ["c", "--check-known"]);
  expect(code).toBe(1);
  expect(out).toContain(`a survivor still ${UNREAD}`);
  writeFileSync(path, text.replaceAll(UNREAD, "the same here"));
  [code, out] = await runMain(root, ["c", "--check-known"]);
  expect([code, out]).toEqual([0, "2 listed, 0 stale"]);
});

test("a rerun keeps whys and drops killed entries", async () => {
  const { root } = scratch();
  const path = join(root, "tests/mutants/c/inner/two.txt");
  write(root, {
    "tests/mutants/c/inner/two.txt": `# kept comment\n# ran at ${"0".repeat(40)} (file ${"0".repeat(40)}): 1 mutants, 0 killed, 1 survived, 0 timed out\nminus-to-plus | let y = x + 1; | a why\nliteral-plus-one | let y = x - 2; | killed now\n`,
  });
  // Every mutant is killed now: both entries go, the comment stays, and the stamp is the new run's.
  let [code] = await runMain(root, ["c", "--file", "inner/two.rt", "--all", "--record"], "killed");
  expect(code).toBe(0);
  expect(readFileSync(path, "utf8").split("\n")[0]).toBe("# kept comment");
  expect(readStamp(path)?.killed).toBe(2);
  expect(readFileSync(path, "utf8")).not.toContain("let y");
  // Every mutant survives: the read entry keeps its why, the other is UNREAD.
  writeFileSync(path, "# kept comment\nminus-to-plus | let y = x + 1; | a why\n");
  [code] = await runMain(root, ["c", "--file", "inner/two.rt", "--all", "--record"]);
  expect(code).toBe(1);
  expect(readFileSync(path, "utf8").split("\n").slice(2, 4)).toEqual(["minus-to-plus | let y = x + 1; | a why", `literal-plus-one | let y = x - 2; | ${UNREAD}`]);
});

test("record refuses a file that differs from the commit, and a part of a run", async () => {
  const { root, crate } = scratch();
  writeFileSync(join(crate, "src/lib.rt"), `${ONE}\n`);
  expect((await runMain(root, ["c", "--file", "lib.rt", "--all", "--record"]))[0]).toBe(2);
  expect((await runMain(root, ["c", "--file", "inner/two.rt", "--count", "3", "--record"]))[0]).toBe(2);
});

test("check-known and coverage read the records", async () => {
  const { root, crate } = scratch();
  await runMain(root, ["c", "--all", "--record"], "killed");
  let [code, out] = await runMain(root, ["c", "--check-known"]);
  expect(code).toBe(0);
  [code, out] = await runMain(root, ["c", "--coverage"]);
  expect(out).toContain("crates/g/c/src/lib.rt: 2 mutants, current: ran at");
  expect(out).toContain("current records cover 4 of 4 mutants; their runs: 4 killed, 0 survived, 0 timed out, 100.0% killed");
  // The file changes: its record is stale, and no longer counted.
  writeFileSync(join(crate, "src/lib.rt"), ONE.replace("x + 1", "x + 2"));
  [code, out] = await runMain(root, ["c", "--coverage"]);
  expect(out).toContain("crates/g/c/src/lib.rt: 2 mutants, stale: ran at");
  expect(out).toContain("cover 2 of 4 mutants");
  // A record with no stamp, a record of no file, and an entry that is no longer a mutant fail.
  write(root, { "tests/mutants/c/lib.txt": "literal-plus-one | let y = x + 2; | gone\n", "tests/mutants/c/gone.txt": "" });
  [code, out] = await runMain(root, ["c", "--check-known"]);
  expect(code).toBe(1);
  expect(out).toContain("tests/mutants/c/lib.txt: no stamp: write it with `bun tools/typescript/src/mutants.ts c --file lib.rt --all --record`");
  expect(out).toContain("tests/mutants/c/lib.txt: no longer a mutant of crates/g/c/src/lib.rt");
  expect(out).toContain("tests/mutants/c/gone.txt: crates/g/c/src/gone.rt isn't one of c's files");
});

test("a run builds each mutant, restores the files, and lists survivors", async () => {
  const { root, crate } = scratch();
  const seen: string[] = [];
  const lines: string[] = [];
  let builds = 0;
  const env = scratchEnv(root, new Map([["c", "crates/g/c"]]), lines, {
    build: async () => {
      seen.push(readFileSync(join(crate, "src/lib.rt"), "utf8"));
      return builds++ === 0 ? "survived" : builds === 2 ? "killed" : "survived";
    },
  });
  const code = await main(["c", "--file", "lib.rt", "--all"], env);
  expect(code).toBe(1);
  // The baseline, then each mutant in its file; the file is as it was after.
  expect(seen).toEqual([ONE, ONE.replace("x + 1", "x - 1"), ONE.replace("x + 1", "x + 2")]);
  expect(readFileSync(join(crate, "src/lib.rt"), "utf8")).toBe(ONE);
  expect(lines).toContain("[1/2] killed   crates/g/c/src/lib.rt:3: plus-to-minus: let y = x - 1;");
  expect(lines.join("\n")).toContain("\n1 killed, 1 survived, 0 known to be equivalent, 0 timed out\n  survived crates/g/c/src/lib.rt:3: literal-plus-one\n    was: let y = x + 1;\n    now: let y = x + 2;");
});

test("the command line's errors", async () => {
  const { root } = scratch();
  expect((await runMain(root, []))[0]).toBe(2);
  expect((await runMain(root, ["--changed", "main", "c"]))[0]).toBe(2);
  expect((await runMain(root, ["c", "--count", "x"]))[0]).toBe(2);
  expect((await runMain(root, ["nope"]))[0]).toBe(1);
  expect((await runMain(root, ["--help"]))[0]).toBe(0);
});

// --- `--changed` end to end, in a scratch root, with every build passing: so each mutant survives. Crate
// `one` may have one record for every file; `two` never does, so it is sampled for a kill rate.

const CRATE = "pub fn inc(x: u64) -> u64\n{\n    let y = x + 1;\n    y\n}\n";
const CHANGED = ["crates/g/one/src/lib.rt", "crates/g/two/src/lib.rt"];

type SampleOpts = {
  records?: Record<string, string>;
  rateCount?: number;
  rateBudget?: number;
  check?: (root: string) => void;
  changed?: string[];
  warm?: (targets: string[], tests: string[]) => string[] | null;
  clock?: () => number;
  budget?: number;
  cost?: number;
};

let builds: string[] = [];
let warmed: [string[], string[]][] = [];

/**
 * `records` is {path under tests/mutants/two/: text}; "STAMP" in it is a current stamp of two's lib.rt.
 * `changed` is what the head changes; no file has tests in it on either side. `warm` stands for the
 * baseline build (default: it passes); `clock`, for the clock. With `cost`, the clock is a fake one, from
 * 0, that each mutant's build moves on that many seconds. Each mutant's build target is kept in `builds`,
 * each baseline's (targets, tests) in `warmed`.
 */
async function runSample(known: string | null, o: SampleOpts = {}): Promise<[number, string]> {
  builds = [];
  warmed = [];
  const now = [0];
  const root = mkdtempSync(join(dir, "root-"));
  for (const name of ["one", "two"]) write(root, { [`crates/g/${name}/src/lib.rt`]: CRATE });
  mkdirSync(join(root, "tests/mutants"), { recursive: true });
  if (known !== null) write(root, { "tests/mutants/one.txt": known });
  const stamp = stampLine("c".repeat(40), blobOf(join(root, "crates/g/two/src/lib.rt")), { mutants: 2, killed: 0, survived: 2, timeout: 0 });
  for (const [rel, text] of Object.entries(o.records ?? {})) write(root, { [`tests/mutants/two/${rel}`]: text.replace("STAMP", stamp) });
  const dirs = new Map(["one", "two"].map((n) => [n, `crates/g/${n}`]));
  const lines: string[] = [];
  const env = scratchEnv(root, dirs, lines, {
    build: async (target) => {
      builds.push(target);
      now[0] = (now[0] ?? 0) + (o.cost ?? 0);
      return "survived";
    },
    warm: async (targets, tests) => {
      warmed.push([targets, tests]);
      return o.warm ? o.warm(targets, tests) : null;
    },
    changedPaths: () => o.changed ?? CHANGED,
    clock: o.cost !== undefined ? () => now[0] ?? 0 : (o.clock ?? (() => performance.now() / 1000)),
  });
  const args: SampleArgs = {
    changed: "main",
    seed: 5,
    count: 4,
    budget: o.budget ?? 60,
    timeout: 10,
    noTests: true,
    test: [],
    rateCount: o.rateCount ?? 2,
    rateBudget: o.rateBudget ?? 60,
    noLog: false,
  };
  const code = await sampleChanged(env, args);
  o.check?.(root);
  expect(readFileSync(join(root, "crates/g/one/src/lib.rt"), "utf8")).toBe(CRATE);
  expect(readFileSync(join(root, "crates/g/two/src/lib.rt"), "utf8")).toBe(CRATE);
  return [code, `${lines.join("\n")}\n`];
}

const LISTED = "plus-to-minus | let y = x - 1; | same\nliteral-plus-one | let y = x + 2; | same\n";

test("an unlisted survivor fails and says how to record it", async () => {
  const [code, out] = await runSample("plus-to-minus | let y = x - 1; | the same here\n");
  expect(code).toBe(1);
  expect(out).toContain("equivalent crates/g/one/src/lib.rt:3: plus-to-minus");
  expect(out).toContain("would be listed in tests/mutants/one.txt as: literal-plus-one | let y = x + 2; | WHY");
});

test("listed survivors pass", async () => {
  const [code, out] = await runSample(LISTED);
  expect(code).toBe(0);
  expect(out).toContain("2 crate(s) changed since main, 2 sampled");
  expect(out).toContain("kill rate: one: 0 of 2 killed (0%)\n");
  expect(out).toContain("(rerun: bun tools/typescript/src/mutants.ts one --count 4 --seed 5)");
});

test("a crate with no record gives a kill rate and never fails", async () => {
  const [code, out] = await runSample(null);
  expect(code).toBe(0);
  expect(out).toContain("two: 2 mutant(s) of the whole crate, for a kill rate");
  expect(out).toContain("kill rate: two: 0 of 2 killed (0%), from the whole crate (no record yet)");
  expect(out).toContain("two: survived in a file with no current record, so counted in the rate and not failed");
});

test("a current record's survivor fails and a stale one's does not", async () => {
  let [code, out] = await runSample(null, { records: { "lib.txt": "STAMP\nplus-to-minus | let y = x - 1; | same\n" } });
  expect(code).toBe(1);
  expect(out).toContain("equivalent crates/g/two/src/lib.rt:3: plus-to-minus");
  expect(out).toContain("would be listed in tests/mutants/two/lib.txt as: literal-plus-one | let y = x + 2; | WHY");
  expect(out).toContain("from the whole crate (per-file records)");
  // A stamp of other text is stale: the file has changed since its run, so it doesn't fail.
  const stale = `# ran at ${"c".repeat(40)} (file ${"d".repeat(40)}): 2 mutants, 0 killed, 2 survived, 0 timed out`;
  [code, out] = await runSample(null, { records: { "lib.txt": `${stale}\n` } });
  expect(code).toBe(0);
});

test("the rate budget bounds a crate's later mutants, and the budget every one", async () => {
  // Spent from the start, the rate budget still leaves each crate its first mutant (#2502).
  let [code, out] = await runSample(null, { rateBudget: -1 });
  expect(code).toBe(0);
  expect(builds.length).toBe(2);
  expect(out).toContain("note: one: 1 of its mutants not built, since the budget is spent");
  expect(out).toContain("note: two: 1 of its mutants not built, since the budget is spent");
  expect(out).not.toContain("warning:");
  // --budget bounds them all, the first ones too.
  [code, out] = await runSample(null, { budget: -1 });
  expect(builds.length).toBe(0);
  expect(out).toContain("2 crate(s) changed since main, 0 sampled");
  [code, out] = await runSample(null, { rateCount: 0 });
  expect(out).toContain("two: skipped, since it has no record for every file and --rate-count is 0");
});

test("a survivor main has too is reported and not failed", async () => {
  // The head changes only crate one's proofs: the unlisted survivor in its lib.rt is main's.
  let [code, out] = await runSample("plus-to-minus | let y = x - 1; | the same here\n", { changed: ["crates/g/one/proofs/P.antt"] });
  expect(code).toBe(0);
  expect(out).toContain("1 survivor(s) that main has too, in a file this head doesn't change, so not failed");
  expect(out).toContain(
    "one: crates/g/one/src/lib.rt:3: literal-plus-one: let y = x + 2;\n    would be listed in tests/mutants/one.txt as: literal-plus-one | let y = x + 2; | WHY",
  );
  expect(out).not.toContain("new survivor");
  // A spec it changes is the head's own doing, so the survivor fails.
  [code, out] = await runSample("plus-to-minus | let y = x - 1; | the same here\n", { changed: ["crates/g/one/proofs/P.antt", "crates/g/one/specs/S.antt"] });
  expect(code).toBe(1);
  expect(out).toContain("1 new survivor(s)");
});

test("the baseline is built warm once and not charged to the budget", async () => {
  // The baseline takes 1000 s, far past both budgets (60 s); the clock reads it only when warm has run.
  // Charged, it would skip both crates, as B60's run did.
  const now = [0];
  const [code, out] = await runSample(LISTED, {
    warm: () => {
      now[0] = (now[0] ?? 0) + 1000;
      return null;
    },
    clock: () => now[0] ?? 0,
  });
  expect(code).toBe(0);
  expect(warmed).toEqual([[["//crates/g/one:one", "//crates/g/two:two"], []]]);
  expect(out).toContain("The 2 crate(s) to sample, built and tested as they are, before the budget starts");
  expect(out).toContain("2 crate(s) changed since main, 2 sampled");
  expect(out).not.toContain("warning:");
  // Each build of `build` is a mutant's: none is a crate's baseline, and each crate's file was changed.
  expect(builds.length).toBe(4);
});

test("a crate broken as it is fails before any mutant", async () => {
  await expect(runSample(null, { warm: (targets) => ["bazel", "build", ...targets] })).rejects.toThrow(
    "`bazel build //crates/g/one:one //crates/g/two:two` fails before any mutant is made",
  );
  expect(builds).toEqual([]);
});

test("a crate the budget leaves with none built is a warning", async () => {
  let [code, out] = await runSample(null, { budget: -1 });
  expect(code).toBe(0);
  expect(out).toContain(
    `\n${WARNING}one: none of its 2 mutant(s) built, since the budget is spent\n${WARNING}two: none of its 2 mutant(s) built, since the budget is spent\n`,
  );
  expect(out).not.toContain("kill rate:");
  // A budget that ends part way: one's first mutant runs past it (100 s of 50), so two gets none.
  [code, out] = await runSample(null, { budget: 50, cost: 100 });
  expect(code).toBe(0);
  expect(out).toContain("kill rate: one: 0 of 1 killed (0%)");
  expect(out).toContain(`\n${WARNING}two: none of its 2 mutant(s) built, since the budget is spent\n`);
});

test("every changed crate gets a turn before any gets a second", async () => {
  // B68 (#2502): a crate at a time, the first crates drawn spent the 180 s rate budget, and cli, eval,
  // lower and syntax built none. In turns, with each mutant taking 100 s against a rate budget of 60:
  // each crate's first is built, and neither's second.
  let [code, out] = await runSample(null, { rateBudget: 60, budget: 900, cost: 100 });
  expect(code).toBe(0);
  expect(builds).toEqual(["//crates/g/one:one", "//crates/g/two:two"]);
  expect(out).toContain("2 crate(s) changed since main, 2 sampled");
  expect(out).not.toContain("warning:");
  // With 250 s, the second turn starts at 200 s, so one gets its second, and two's, at 300 s, is past it.
  [code, out] = await runSample(null, { rateBudget: 250, budget: 900, cost: 100 });
  expect(builds).toEqual(["//crates/g/one:one", "//crates/g/two:two", "//crates/g/one:one"]);
  expect(out).toContain("kill rate: one: 0 of 2 killed (0%)");
  expect(out).toContain("note: two: 1 of its mutants not built, since the budget is spent");
  // A crate with a record for every file is bound only by --budget: its later turns go on after the rate
  // budget is spent, while two's don't.
  [code, out] = await runSample(LISTED, { rateBudget: 60, budget: 900, cost: 100 });
  expect(builds).toEqual(["//crates/g/one:one", "//crates/g/two:two", "//crates/g/one:one"]);
  expect(out).toContain("[1/4] one: equivalent crates/g/one/src/lib.rt:3");
});

test("each sample is logged", async () => {
  await runSample("plus-to-minus | let y = x - 1; | same\n", {
    budget: 900,
    rateBudget: 900,
    cost: 100,
    check: (root) => {
      let rows = ratesSummary(join(root, RATES));
      expect(rows.map((r) => r.slice(0, 4))).toEqual([
        ["one", 1, 2, 0],
        ["two", 1, 2, 0],
      ]);
      // The seconds each crate's mutants took, a mean a mutant (#2502).
      expect(rows.map((r) => r[5])).toEqual([100, 100]);
      // A row written before they were timed counts in the rate, and not in the mean.
      appendFileSync(join(root, RATES), `${["2026-12-20T00:00:00", "ab", "one", "whole", "5", "3", "3", "0", "0", "0"].join("\t")}\n`);
      rows = ratesSummary(join(root, RATES));
      expect([...(rows[0] ?? []).slice(1, 4), (rows[0] ?? [])[5]]).toEqual([2, 5, 3, 100]);
    },
  });
});

test("a signal during a mutant's build stops the run with 130, its files restored", async () => {
  const { root, crate } = scratch();
  let signal: string | null = null;
  let builds = 0;
  const env = scratchEnv(root, new Map([["c", "crates/g/c"]]), [], {
    build: async () => {
      if (builds++ === 1) signal = "SIGINT"; // the first mutant's build
      return "survived";
    },
    interrupted: () => signal,
  });
  expect(await main(["c", "--file", "lib.rt", "--all"], env)).toBe(130);
  expect(builds).toBe(2);
  expect(readFileSync(join(crate, "src/lib.rt"), "utf8")).toBe(ONE);
  expect(existsSync(join(root, "build/plant.lock"))).toBe(false);
  // During the build as it is, before any mutant: 130 too, nothing planted.
  signal = "SIGTERM";
  builds = 0;
  expect(await main(["c", "--file", "lib.rt", "--all"], env)).toBe(130);
  expect(builds).toBe(1);
});
