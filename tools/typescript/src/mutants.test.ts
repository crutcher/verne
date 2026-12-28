/**
 * Tests of lib/mutants.ts's mutant maker and records, with no build (ported from
 * tools/python/mutants_test.py, #829).
 */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import {
  allMutants,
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
} from "../lib/mutants.ts";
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
  const paths = ["crates/math/nat/src/lib.rt", "crates/math/nat/laws/src/lib.rt", "crates/rattle/show/README.md", "tools/python/mutants.py"];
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
