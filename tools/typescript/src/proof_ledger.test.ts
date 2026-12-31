// Tests of tools/typescript/src/proof_ledger.ts (#369; ported from tools/python/proof_ledger_test.py, #829),
// on a repository made for them.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkExists, ledgerDirs, load, missing, parseArgs, Repo, summary, testLibraries, theoremExists, transitive } from "./proof_ledger.ts";
import { pyRepr } from "../lib/pyrepr.ts";

const LEDGER_HEAD = "| Id | Claim | Status | Rests on |\n|---|---|---|---|\n";
let root = "";

const write = (rel: string, text: string) => writeFileSync(join(root, rel), text);
const repo = () => new Repo(root, new Map([["a", "crates/a"]]));
// A crate's ledger claims its marks (#1096): `open` here, since the root has none, unless a test gives its own row.
const MARKS = "| `a.marks` | every function ends and never panics | open: #1 | |";
const ledger = (rows: string[], where = "crates/a/PROOFS.md") => {
  const all = where.startsWith("crates/") && !rows.some((r) => r.startsWith("| `a.marks`")) ? [...rows, MARKS] : rows;
  write(where, "# a\n\n" + LEDGER_HEAD + all.join("\n") + "\n");
};
const loaded = () => load(repo());

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "proof_ledger_test-"));
  for (const d of ["crates/a/src", "crates/a/specs", "tools/python", "tools/typescript/lib/difftest_gens", "tests", "docs"]) mkdirSync(join(root, d), { recursive: true });
  write(
    "crates/a/src/lib.rt",
    "pub fn f(x: u32) -> u32\n    ensures { result ≡ specs.f x }\n{\n    x\n}\n" + "fn g(x: u32) -> u32 { x }\n#[test]\nfn checks_f() {}\n",
  );
  write("crates/a/specs/Lib.antt", "pub f-thm : ⊤\nabbrev pub other : ⊤\n");
  write("tools/python/difftest.py", "");
  write("tools/typescript/lib/difftest_gens/a.ts", 'export const GENERATORS = {\n  sub: genSub,\n};\n\nexport const CRATE: Crate = {\n  ops: {\n    add: ["int"],\n  },\n};\n');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

test("missing lists uncited contracts", () => {
  write("crates/a/src/more.rt", "pub fn h(x: u32) -> u32\n    ensures { result ≡ x }\n{\n    x\n}\n" + "fn private(x: u32) -> u32\n    ensures { result ≡ x }\n{\n    x\n}\n");
  mkdirSync(join(root, "crates/a/src/tests"));
  write("crates/a/src/tests/t.rt", "pub fn in_test(x: u32) -> u32\n    ensures { result ≡ x }\n{\n    x\n}\n");
  ledger(["| `a.f` | f is its spec | proved: `f` | |"]);
  expect(missing(repo()).map(([c, n]) => [c, n])).toEqual([["a", "h"]]);
});

test("a good ledger", () => {
  ledger([
    "| `a.f` | f is its spec | proved: `f` | |",
    "| `a.thm` | a theorem | proved: `f-thm` | `a.f` |",
    "| `a.julia` | the spec is Julia's | checked: `checks_f` on 3 cases | |",
    "| `a.diff` | add is Julia's | checked: `difftest a add` | |",
    "| `a.script` | a script checks it | checked: `tools/python/difftest.py` | |",
    "| `a.later` | later | open: #12 | |",
  ]);
  const { claims, errors } = loaded();
  expect(errors).toEqual([]);
  const levels = transitive(claims);
  expect(levels.get("a.thm")).toBe("proved");
  expect(levels.get("a.later")).toBe("open");
});

test("a difftest operation is one of its crate's module's CRATE (#1971)", () => {
  write("tools/typescript/lib/difftest_gens/b.ts", 'export const GENERATORS = {\n  sub: genSub,\n};\n\nexport const CRATE: Crate = {\n  ops: {\n    mul: ["nat", "nat"],\n  },\n};\n');
  expect(checkExists(repo(), null, "difftest b mul")).toBe(true);
  expect(checkExists(repo(), null, "difftest b sub")).toBe(false);
  expect(checkExists(repo(), null, "difftest c mul")).toBe(false);
});

test("a trait's method declared with its contract", () => {
  write("crates/a/src/tr.rt", "pub trait T {\n    fn m(self) -> u8\n        requires { ⊤ }\n        ensures { result ≡ 1 };\n\n    fn plain(self) -> u8;\n}\n");
  ledger(["| `a.m` | m is 1 | proved: `T::m` | |"]);
  expect(loaded().errors).toEqual([]);
  ledger(["| `a.plain` | no contract | proved: `T::plain` | |"]);
  expect(loaded().errors.length).toBe(1);
});

test("marks are the roots", () => {
  ledger(["| `a.marks` | every function ends and never panics | proved: `marks` | |"]);
  expect(loaded().errors.length).toBe(1);
  write("crates/a/src/lib.rt", "#![total]\n#![never_panics]\n" + readFileSync(join(root, "crates/a/src/lib.rt"), "utf8"));
  expect(loaded().errors).toEqual([]);
});

test("a script needs an sh_test that runs it", () => {
  ledger(["| `a.host` | the host works | checked: `crates/a/tests/host_test.sh` | |"]);
  mkdirSync(join(root, "crates/a/tests"));
  const rule = 'sh_test(\n    name = "host_test",\n    srcs = ["host_test.sh"],\n)\n';
  write("crates/a/tests/BUILD.bazel", rule);
  expect(loaded().errors.length).toBe(1); // no script
  write("crates/a/tests/host_test.sh", "");
  expect(loaded().errors).toEqual([]);
  write("crates/a/tests/BUILD.bazel", rule.replace("host_test.sh", "other.sh") + 'filegroup(\n    srcs = ["host_test.sh"],\n)\n');
  expect(loaded().errors.length).toBe(1); // nothing runs it
  unlinkSync(join(root, "crates/a/tests/BUILD.bazel"));
  expect(loaded().errors.length).toBe(1);
});

test("names that don't exist", () => {
  ledger([
    "| `a.g` | g has no ensures | proved: `g` | |",
    "| `a.nope` | no such theorem | proved: `missing-thm` | |",
    "| `a.t` | no such test | checked: `no_test` | |",
    "| `a.d` | no such op | checked: `difftest a sub` | |",
  ]);
  expect(loaded().errors.length).toBe(4);
});

test("ids and rests", () => {
  ledger([
    "| `a.f` | one | proved: `f` | `a.missing` |",
    "| `a.f` | twice | proved: `f` | |",
    "| `b.f` | another crate's id | proved: `f` | |",
    "| a.f | not ticked | proved: `f` | |",
  ]);
  const text = loaded().errors.join("\n");
  expect(text).toContain("rests on `a.missing`");
  expect(text).toContain("is also at");
  expect(text).toContain("isn't the crate's");
  expect(text).toContain("one backticked");
});

test("the transitive status is the weakest", () => {
  ledger([
    "| `a.f` | f | proved: `f` | `a.assumed` |",
    "| `a.assumed` | under an assumption | proved: `f-thm`, assuming: small inputs | `a.checked` |",
    "| `a.checked` | checked only | checked: `checks_f` | |",
  ]);
  ledger(["| `stack.top` | the stack | composed | `a.f` |"], "docs/PROOFS.md");
  const { claims, errors } = loaded();
  expect(errors).toEqual([]);
  const levels = transitive(claims);
  expect(levels.get("a.assumed")).toBe("checked");
  expect(levels.get("stack.top")).toBe("checked");
  expect(summary(claims, levels)).toContain("stack.top: checked");
});

test("a bad status, and composed outside the stack", () => {
  ledger(["| `a.x` | x | believed | |", "| `a.y` | y | composed | `a.x` |"]);
  const text = loaded().errors.join("\n");
  expect(text).toContain("a status is");
  expect(text).toContain("`composed` is for docs/PROOFS.md");
});

test("signatures with clauses", () => {
  write(
    "crates/a/src/more.rt",
    "pub fn h(x: u32) -> u32\n    requires { x < 2 ^ 8 }\n    ensures {\n        result ≡ x\n    }\n{\n    x\n}\n" +
      "fn bare(x: u32) -> u32 { x }\n" +
      "fn next(x: u32) -> u32\n    ensures { result ≡ x }\n{\n    x\n}\n" +
      "impl A {\n    pub fn method(&self) -> u32\n        ensures { result ≡ 1 }\n    {\n        1\n    }\n}\n",
  );
  ledger([
    "| `a.h` | a requires before the ensures | proved: `h` | |",
    "| `a.bare` | no clauses, before one that has them | proved: `bare` | |",
    "| `a.method` | an indented method | proved: `method` | |",
  ]);
  const { errors } = loaded();
  expect(errors.length).toBe(1);
  expect(errors[0]).toContain("`bare`");
});

test("a cycle is open", () => {
  ledger(["| `a.p` | p | proved: `f` | `a.q` |", "| `a.q` | q | proved: `f-thm` | `a.p` |"]);
  const { claims, errors } = loaded();
  expect(errors).toEqual([]);
  expect(transitive(claims).get("a.p")).toBe("open");
});

test("a crate's ledger has its marks row, and the row claims the marks (#1096)", () => {
  write("crates/a/PROOFS.md", "# a\n\n" + LEDGER_HEAD + "| `a.f` | f is its spec | proved: `f` | |\n");
  expect(loaded().errors).toEqual(["crates/a/PROOFS.md: no `a.marks` row: a crate's ledger claims its marks, `proved: `marks`` (docs/CRATES.md, Marks)"]);
  ledger(["| `a.f` | f is its spec | proved: `f` | |", "| `a.marks` | something else | proved: `f` | |"]);
  expect(loaded().errors).toEqual(["crates/a/PROOFS.md, row 2: `a.marks` is the crate's marks: `proved: `marks``, or `open: #N` while its root lacks one, not `proved: `f``"]);
  ledger(["| `a.marks` | marks | checked: `checks_f` | |"]);
  expect(loaded().errors.length).toBe(1);
  ledger(["| `a.marks` | marks, not yet | open: #7 | |"]);
  expect(loaded().errors).toEqual([]);
  ledger([], "docs/PROOFS.md");
  expect(loaded().errors).toEqual([]); // the stack's ledger has no crate, so no marks
});

test("a library under tests/ opts in by having a ledger, and is read as a crate named by its target (#1096)", () => {
  for (const d of ["tests/drivers/d/src", "tests/plain/src"]) mkdirSync(join(root, d), { recursive: true });
  const found = [
    { pkg: "crates/a", target: "a" },
    { pkg: "tests/drivers/d", target: "d_driver" },
    { pkg: "tests/plain", target: "plain" },
  ];
  expect([...testLibraries(root, found)]).toEqual([]); // no ledger, no opting in
  write("tests/drivers/d/PROOFS.md", "# d\n");
  expect([...testLibraries(root, found)]).toEqual([["d_driver", "tests/drivers/d"]]);
  mkdirSync(join(root, "tests/other/src"), { recursive: true });
  write("tests/other/PROOFS.md", "# other\n");
  expect(() => testLibraries(root, [...found, { pkg: "tests/other", target: "d_driver" }])).toThrow("two ledgers' packages named d_driver");

  // Once in, its rows are checked as a crate's, its marks row is asked for, and --missing counts its contracts.
  write("tests/drivers/d/src/main.rt", "#![total]\n#![never_panics]\npub fn answer(x: u32) -> u32\n    ensures { result ≡ x }\n{\n    x\n}\n" + "pub fn reply(x: u32) -> u32\n    ensures { result ≡ x }\n{\n    x\n}\n");
  const both = () => new Repo(root, new Map([["a", "crates/a"], ...testLibraries(root, found)]));
  ledger(["| `a.f` | f is its spec | proved: `f` | |"]);
  write("tests/drivers/d/PROOFS.md", "# d\n\n" + LEDGER_HEAD + "| `d_driver.answer` | its answer | proved: `answer` | `a.marks` |\n| `d_driver.gone` | none | proved: `nothing` | |\n");
  expect(load(both()).errors).toEqual([
    "tests/drivers/d/PROOFS.md, row 2: `nothing` is no function with an `ensures` and no public theorem of d_driver",
    "tests/drivers/d/PROOFS.md: no `d_driver.marks` row: a crate's ledger claims its marks, `proved: `marks`` (docs/CRATES.md, Marks)",
  ]);
  expect(missing(both()).map(([c, n]) => [c, n])).toEqual([["d_driver", "reply"]]);
  write("tests/drivers/d/PROOFS.md", "# d\n\n" + LEDGER_HEAD + "| `d_driver.marks` | marks | proved: `marks` | |\n| `d_driver.answer` | its answer | proved: `answer` | `a.marks` |\n| `d_driver.reply` | its reply | proved: `reply` | |\n");
  expect(load(both()).errors).toEqual([]);
  expect(missing(both())).toEqual([]);
});

test("the repository's ledgers include its proved drivers' (#1096)", () => {
  const dirs = ledgerDirs();
  expect(dirs.get("bigint_driver")).toBe("tests/drivers/bigint");
  expect(dirs.get("driver")).toBe("tests/driver");
  expect(dirs.get("bigint")).toBe("crates/math/bigint");
});

// What the port adds: the places where JavaScript's regular expressions and Python's differ.

test("a name's word boundary knows Unicode letters, as Python's \\b does", () => {
  write("crates/a/src/u.rt", "pub fn héé(x: u32) -> u32\n    ensures { result ≡ x }\n{\n    x\n}\n" + "pub fn hé(x: u32) -> u32 { x }\n");
  ledger(["| `a.he` | hé has no ensures, though héé does | proved: `hé` | |"]);
  expect(loaded().errors.length).toBe(1);
});

test("a ledger with CRLF line ends reads as with LF", () => {
  write("crates/a/PROOFS.md", ("# a\n\n" + LEDGER_HEAD + "| `a.f` | f | proved: `f` | |\n" + MARKS + "\n").replace(/\n/g, "\r\n"));
  const { claims, errors } = loaded();
  expect(errors).toEqual([]);
  expect([...claims.keys()]).toEqual(["a.f", "a.marks"]);
});

test("a wrong header shows the columns as Python's list", () => {
  write("crates/a/PROOFS.md", "| Id | Claim's | Status |\n|---|---|---|\n");
  expect(loaded().errors).toEqual([`crates/a/PROOFS.md: the table's columns are \`Id | Claim | Status | Rests on\`, not ['Id', "Claim's", 'Status']`]);
  expect(pyRepr("a\\b\n")).toBe("'a\\\\b\\n'");
});

test("the command line reads as argparse's", () => {
  expect(parseArgs([])).toEqual({ missing: false });
  expect(parseArgs(["--missing", "--since", "origin/main"])).toEqual({ missing: true, since: "origin/main" });
  expect(parseArgs(["--claim=stack.lexer"])).toEqual({ missing: false, claim: "stack.lexer" });
  expect(parseArgs(["--mis", "--sin", "x"])).toEqual({ missing: true, since: "x" });
  expect(parseArgs(["-h"])).toBe("help");
  expect(parseArgs(["--claim"])).toBe("argument --claim: expected one argument");
  expect(parseArgs(["extra"])).toBe("unrecognized arguments: extra");
});

test("a reject law fixture proves nothing (#843)", () => {
  for (const side of ["accept", "reject"]) {
    mkdirSync(join(root, "crates/a/fixtures", side), { recursive: true });
    write(`crates/a/fixtures/${side}/A.antt`, `pub ${side}-thm : ⊤\n`);
  }
  expect(theoremExists(repo(), "a", "accept-thm")).toBe(true);
  expect(theoremExists(repo(), "a", "reject-thm")).toBe(false);
});
