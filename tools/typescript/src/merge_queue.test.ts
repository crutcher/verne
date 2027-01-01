// Tests of tools/typescript/lib/merge_queue.ts (#1741): import clashes, the landing plan, and picking,
// a PR's own commits and landing on fixture repositories, with a fake GitHub.
import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { changedPackages, COVERAGE_FILE, commitCoverage, crateTargets, closingCitations, earlyCloses, messageCloses, rangeArgs, commitKey, definedName, definedTwice, fillPlan, freshNote, generatedOf, regenerateGenerated, lastFresh, deletedButImported, stalePorts, strayFiles, duplicateImports, duplicateTsImports, git, importedButUndefined, liftedWarnings, moduleFiles, unbalancedAntt, removedButUsed, removedDefinitions, groups, land, ownCommits, knownSubjects, knownTags, layerTag, pickAll, spawnRunner, type Hub, type PrInfo, type Runner, type Stack } from "../lib/merge_queue.ts";
import { otherCheckout } from "./merge_queue.ts";

const run = spawnRunner;

// The landing tests build fixture repositories and run git many times: under a merge lane's load they
// took past bun's 5 s default (L2-B27), so each test gets 30 s.
setDefaultTimeout(30_000);

/** Every temporary directory the tests make, removed after them (4,063 fixtures left in /tmp used up its inodes, B57). */
const temps: string[] = [];
const tempDir = (prefix: string) => { const d = mkdtempSync(join(tmpdir(), prefix)); temps.push(d); return d; };
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });

test("a name imported twice after a merge (B19's builtin_supers, B20's Decl)", () => {
  const text = [
    "use types::templates::builtin_supers;",
    "use types::{builtins, intern, Decl, Node, Param};",
    "use types::templates::{builtin_supers, instantiate, Instance};",
    "use types::{Decl, NO_WRAPPER};",
    "ghost { use Rattle.types.specs.Show as ss };",
    "use crate::show::{alias_name as an, push_name};",
  ].join("\n");
  expect(duplicateImports(text)).toEqual(["Decl", "builtin_supers"]);
  expect(duplicateImports("use a::b;\nuse c::{d, e as b2};\n")).toEqual([]);
  expect(duplicateImports("use a::{x as y};\nuse b::y;\n")).toEqual(["y"]);
});

test("a TypeScript name imported twice after a merge (B29's join)", () => {
  const text = 'import { join } from "node:path";\nimport { spawnSync } from "node:child_process";\nimport { join } from "node:path";\nimport { a as b, type C } from "./x.ts";\n';
  expect(duplicateTsImports(text)).toEqual(["join"]);
  expect(duplicateTsImports('import { a as b } from "x";\nimport { a } from "y";\n')).toEqual([]);
});

test("definitions in Rattle and AnTT, and the ones a diff removes for good", () => {
  expect(definedName("pub fn closed_of(g: &[GNode]) -> u64", "a.rt")).toBe("closed_of");
  expect(definedName("    fn holds(&self) -> bool {", "a.rt")).toBe("holds");
  // B34's #1914 turned `fn ziv` into `macro_rules! ziv`: moved, not removed
  expect(definedName("macro_rules! ziv {", "a.rt")).toBe("ziv");
  expect(removedDefinitions("+++ b/t.rt\n-fn ziv(n: &Nat) -> BigFloat {\n+macro_rules! ziv {\n")).toEqual([]);
  expect(definedName("abbrev pub closed_of : List GNode → ℕ → Option ℕ", "a.antt")).toBe("closed_of");
  expect(definedName("pub unfolding running = (", "a.antt")).toBe("running");
  expect(definedName("unfolding running", "a.antt")).toBe(null);
  expect(definedName("pub found-of : (m : St) → ⊤", "a.antt")).toBe("found-of");
  expect(definedName("unfoldable pub IsOk : Outcome → Type 0", "a.antt")).toBe("IsOk");
  expect(definedName("pattern abbrev pub zero-of : ℕ", "a.antt")).toBe("zero-of");
  expect(definedName("  let x : ℕ = 1", "a.antt")).toBeNull();
  const diff = "+++ b/a.rt\n-pub fn gone(x: u64) -> u64\n-fn moved() {}\n+++ b/b.rt\n+fn moved() {}\n";
  expect(removedDefinitions(diff)).toEqual(["gone"]);
});

test("a name two layers each define in one file (B97's va_call, spill 116)", () => {
  const { work, commit } = fixture();
  commit("lib.rt", "pub fn base() -> u64 { 1 }\n", "main");
  commit("Spec.antt", "abbrev pub old : ℕ\nold = 1\n", "main's spec");
  commit("m.rt", "impl A {\n    fn new() -> A { A }\n}\nimpl B {\n    fn new() -> B { B }\n}\nfn twice() {}\nfn twice() {}\n", "main's own repeats");
  git(run, work, "push", "-q", "origin", "HEAD:main");
  git(run, work, "fetch", "-q", "origin");
  commit("lib.rt", "pub fn base() -> u64 { 1 }\npub fn va_call(n: u64) -> u64 { n }\n", "a layer adds va_call");
  commit("lib.rt", "pub fn base() -> u64 { 1 }\npub fn va_call(n: u64) -> u64 { n }\nfn va_call(m: u64) -> u64 { m }\n", "another adds it too");
  commit("Spec.antt", "abbrev pub old : ℕ\nold = 1\nabbrev pub old : ℕ\nold = 2\n", "a layer defines main's name again");
  expect(definedTwice(run, work, "origin/main").map(f => f.detail)).toEqual(["`old`: Spec.antt:1,3", "`va_call`: lib.rt:2,3"]);
  // Main's own repeats, and names in `impl` blocks, are no layer's doing.
  commit("m.rt", "impl A {\n    fn new() -> A { A }\n}\nimpl B {\n    fn new() -> B { B }\n}\nfn twice() {}\nfn twice() {}\nfn fresh() {}\n", "a new name beside them");
  commit("lib.rt", "pub fn base() -> u64 { 1 }\npub fn va_call(n: u64) -> u64 { n }\nfn va_splat(m: u64) -> u64 { m }\n", "renamed");
  commit("Spec.antt", "abbrev pub old : ℕ\nold = 1\n", "dropped");
  expect(definedTwice(run, work, "origin/main")).toEqual([]);
});

test("a name one layer removes and another still uses (B31's closed_of)", () => {
  const { work, commit } = fixture();
  commit("a.rt", "pub fn closed_of(x: u64) -> u64 { x }\n", "define");
  git(run, work, "push", "-q", "origin", "HEAD:main");
  git(run, work, "fetch", "-q", "origin");
  commit("b.rt", "fn user() -> u64 { closed_of(1) }\n", "a layer uses it");
  commit("a.rt", "pub fn node_of(x: u64) -> u64 { x }\n", "a layer removes it");
  expect(removedButUsed(run, work, "origin/main").map(f => f.detail)).toEqual(["`closed_of`: b.rt:1:fn user() -> u64 { closed_of(1) }"]);
  // a file whose own local has the name means its own (B34's `refused`, `pairs`)
  commit("c.rt", "fn other() -> u64 { let closed_of = 2; closed_of }\n// closed_of, in a comment\n", "a local");
  expect(removedButUsed(run, work, "origin/main").length).toBe(1);
  commit("b.rt", "fn user() -> u64 { node_of(1) }\n", "fixed");
  expect(removedButUsed(run, work, "origin/main")).toEqual([]);
});

test("a removed Rattle name that a Rattle file imports from AnTT for its contracts is not used (B83's same_by)", () => {
  const { work, commit } = fixture();
  commit("v.rt", "fn same_by(a: u64, b: u64) -> bool { a == b }\nfn eq(a: u64) -> bool { same_by(a, a) }\n", "define");
  commit("f.rt", "ghost { from Rattle.facts.specs.Lemmas.Lists use all_of, same_by };\nfn g(xs: &[u64]) -> bool\n    ensures { result ≡ same_by eq xs xs }\n{ true }\n", "a contract names the AnTT one");
  git(run, work, "push", "-q", "origin", "HEAD:main");
  git(run, work, "fetch", "-q", "origin");
  commit("v.rt", "fn eq(a: u64) -> bool { a == a }\n", "a layer removes the Rattle one");
  expect(removedButUsed(run, work, "origin/main")).toEqual([]);
  // a Rattle file with no such import still counts
  commit("h.rt", "fn h() -> bool { same_by(1, 1) }\n", "a real use");
  expect(removedButUsed(run, work, "origin/main").map(f => f.detail)).toEqual(["`same_by`: h.rt:1:fn h() -> bool { same_by(1, 1) }"]);
});

test("a removed Rattle name that a contract names as spec.NAME is not used (B112's s_run_with)", () => {
  const { work, commit } = fixture();
  commit("r.rt", "pub fn s_run_with(n: u64) -> u64 { n }\nfn run(n: u64) -> u64\n    ensures { result ≡ spec.s_run_with n }\n{ s_run_with(n) }\n", "define");
  git(run, work, "push", "-q", "origin", "HEAD:main");
  git(run, work, "fetch", "-q", "origin");
  commit("r.rt", "fn run(n: u64) -> u64\n    ensures { result ≡ spec.s_run_with n }\n{ n }\n", "a layer removes the Rattle one");
  expect(removedButUsed(run, work, "origin/main")).toEqual([]);
  // a bare call still counts
  commit("t.rt", "fn t() -> u64 { s_run_with(1) }\n", "a real use");
  expect(removedButUsed(run, work, "origin/main").map(f => f.detail)).toEqual(["`s_run_with`: t.rt:1:fn t() -> u64 { s_run_with(1) }"]);
});

test("a removed Rattle name that a contract names through a ghost alias is not used (#4510's tell_all)", () => {
  const { work, commit } = fixture();
  const use = "ghost { use M.specs.Binding as bd };\nfn run(n: u64) -> u64\n    ensures { result ≡ bd.tell_all n }\n{ n }\n";
  commit("r.rt", "fn tell_all(n: u64) -> u64 { n }\n", "define");
  commit("e.rt", use, "a contract with the AnTT name");
  git(run, work, "push", "-q", "origin", "HEAD:main");
  git(run, work, "fetch", "-q", "origin");
  commit("r.rt", "fn other(n: u64) -> u64 { n }\n", "a layer removes the Rattle one");
  expect(removedButUsed(run, work, "origin/main")).toEqual([]);
  // the same spelling where the file has no such alias, and a bare call, still count
  commit("n.rt", "fn n(bd: B) -> u64 { bd.tell_all(1) }\n", "no alias");
  commit("t.rt", "fn t() -> u64 { tell_all(1) }\n", "a real use");
  expect(removedButUsed(run, work, "origin/main").map(f => f.detail)).toEqual([
    "`tell_all`: n.rt:1:fn n(bd: B) -> u64 { bd.tell_all(1) }",
    "`tell_all`: t.rt:1:fn t() -> u64 { tell_all(1) }",
  ]);
});

test("a removed name that is another module's constructor is not used (B57's foreign)", () => {
  const { work, commit } = fixture();
  commit("e.antt", "pub foreign : ℕ → Bool\nforeign n = true\n", "define");
  commit("s.antt", "mutual\n  pub data Value : Type 0 where\n    inst : ℕ → Value\n    foreign : Value\n", "a constructor");
  commit("u.antt", "f : Value\nf = foreign\n", "a use of the constructor");
  git(run, work, "push", "-q", "origin", "HEAD:main");
  git(run, work, "fetch", "-q", "origin");
  commit("e.antt", "pub other : ℕ → Bool\nother n = true\n", "a layer removes the function");
  expect(removedButUsed(run, work, "origin/main")).toEqual([]);
});

test("a removed AnTT name another file imports from a different module is not used (#3016's is_gt)", () => {
  const { work, commit } = fixture();
  commit("crates/e/specs/Ops.antt", "pub is_gt : ℕ → Bool\nis_gt n = true\n", "define");
  commit("crates/x/specs/Lib.antt", "from Rattle.core.specs.Traits.Cmp use Ordering, is_ge, is_gt\nabove = is_gt\n", "core's is_gt");
  commit("crates/e/specs/Use.antt", "from Rattle.e.specs.Ops use is_gt\nf = is_gt\n", "eval's own");
  git(run, work, "push", "-q", "origin", "HEAD:main");
  git(run, work, "fetch", "-q", "origin");
  commit("crates/e/specs/Ops.antt", "pub other : ℕ → Bool\nother n = true\n", "a layer removes eval's is_gt");
  expect(removedButUsed(run, work, "origin/main").map(f => f.detail.split(":")[0])).toEqual(["`is_gt`", "`is_gt`"]);
  expect(removedButUsed(run, work, "origin/main").every(f => f.detail.includes("crates/e/specs/Use.antt"))).toBe(true);
});

test("a deleted file's definitions are removed from it, not from /dev/null", () => {
  expect(removedDefinitions("--- a/gone.rt\n+++ /dev/null\n-pub fn gone() {}\n")).toEqual(["gone"]);
});

const stack = (number: number, prs: [number, string][]): Stack => ({ number, base: "main", prs: prs.map(([n, s]) => ({ number: n, state: s })) });

test("the plan: a stack's bottom layers at once, everything else alone", () => {
  const plan: [number, string[]][] = [[1, ["a"]], [2, ["b"]], [3, ["c"]], [4, ["d"]], [5, ["e"]]];
  const g = groups(plan, [stack(10, [[2, "open"], [3, "open"], [9, "open"]]), stack(11, [[7, "merged"], [4, "open"], [5, "open"]])]);
  expect(g.map(x => [x.kind, x.items.map(i => i[0])])).toEqual([["rest", [1]], ["stack", [2, 3]], ["rest", [4]], ["rest", [5]]]);
});

/** A repository with an `origin` (bare) holding main, and a clone to work in. */
function fixture(): { origin: string; work: string; commit: (file: string, text: string, msg: string) => string } {
  const dir = tempDir("merge-queue-");
  const origin = join(dir, "origin.git"), work = join(dir, "work");
  git(run, dir, "init", "-q", "--bare", "-b", "main", origin);
  git(run, dir, "clone", "-q", origin, work);
  for (const [k, v] of [["user.name", "t"], ["user.email", "t@t"], ["merge.conflictstyle", "diff3"], ["commit.gpgsign", "false"]]) git(run, work, "config", k!, v!);
  const commit = (file: string, text: string, msg: string) => {
    mkdirSync(dirname(join(work, file)), { recursive: true });
    writeFileSync(join(work, file), text);
    git(run, work, "add", file);
    git(run, work, "commit", "-q", "-m", msg);
    return git(run, work, "rev-parse", "HEAD");
  };
  commit("README.md", "| a | 1 |\n| b | 1 |\n", "start");
  git(run, work, "push", "-q", "origin", "HEAD:main");
  git(run, work, "fetch", "-q", "origin");
  return { origin, work, commit };
}

/** A commit of `file` in `work` with the given author and committer dates (git's environment). */
function commitAt(work: string, file: string, text: string, msg: string, env: Record<string, string>): string {
  mkdirSync(dirname(join(work, file)), { recursive: true });
  writeFileSync(join(work, file), text);
  git(run, work, "add", file);
  const r = Bun.spawnSync(["git", "commit", "-q", "-m", msg], { cwd: work, env: { ...process.env, ...env } });
  if (r.exitCode !== 0) throw new Error(r.stderr.toString());
  return git(run, work, "rev-parse", "HEAD");
}

test("picking resolves a row both layers edited apart, and stops on an overlap", () => {
  const { work, commit } = fixture();
  git(run, work, "checkout", "-q", "-b", "layer");
  const theirs = commit("README.md", "| a | 1, more |\n| b | 1 |\n", "theirs edits a");
  git(run, work, "checkout", "-q", "-b", "other", "origin/main");
  const clash = commit("README.md", "| a | 1 |\n| b | 9 |\n", "theirs sets b");
  git(run, work, "checkout", "-q", "-b", "batch", "origin/main");
  commit("README.md", "| a | 1 |\n| new | 0 |\n| b | 1, also |\n", "ours edits b");
  const r = pickAll(run, work, [theirs]);
  expect(r.stoppedAt).toBeNull();
  expect(readFileSync(join(work, "README.md"), "utf8")).toBe("| a | 1, more |\n| new | 0 |\n| b | 1, also |\n");
  const s = pickAll(run, work, [clash]);
  expect(s.stoppedAt).toBe(clash);
  expect(s.notes.join("\n")).toContain("unresolved");
  expect(readFileSync(join(work, "README.md"), "utf8")).toContain("<<<<<<<");
});

test("a file main deleted and a layer changed stops the pick, never comes back", () => {
  const { work, commit } = fixture();
  commit("old.py", "x = 1\n", "add old");
  git(run, work, "push", "-q", "origin", "HEAD:main");
  git(run, work, "checkout", "-q", "-b", "layer");
  const edit = commit("old.py", "x = 2\n", "edit old");
  git(run, work, "checkout", "-q", "-b", "batch", "main");
  git(run, work, "rm", "-q", "old.py");
  git(run, work, "commit", "-q", "-m", "port and delete old");
  const r = pickAll(run, work, [edit]);
  expect(r.stoppedAt).toBe(edit);
  expect(r.notes.join("\n")).toContain("old.py: DU conflict");
});

test("a PR's own commits skip what main has, by patch or by subject", () => {
  const { work, commit } = fixture();
  git(run, work, "checkout", "-q", "-b", "pr");
  const landed = commit("a.txt", "a\n", "layer one");
  const mine = commit("b.txt", "b\n", "layer two");
  // main has layer one squashed under its PR's title, with a different patch (a conflict was resolved)
  git(run, work, "checkout", "-q", "main");
  commit("a.txt", "a, resolved\n", "layer one (#7)");
  git(run, work, "push", "-q", "origin", "main", "pr");
  git(run, work, "fetch", "-q", "origin");
  const known = new Set(["layer one"]);
  const cs = ownCommits(run, work, { base: "main", head: "pr" }, known);
  expect(cs.map(c => [c.sha, c.verdict])).toEqual([[landed, "in main? (subject)"], [mine, "pick"]]);
});

test("a PR's own commits skip an older version of a layer that main has, by its layer tag", () => {
  const { work, commit } = fixture();
  git(run, work, "checkout", "-q", "-b", "pr");
  const at = (t: number) => ({ GIT_AUTHOR_DATE: `@${t} +0000`, GIT_COMMITTER_DATE: `@${t} +0000` });
  const older = commitAt(work, "a.txt", "a\n", "eval: a first try (#40, layer 1)", at(1000));
  const mine = commitAt(work, "b.txt", "b\n", "eval: the next step (#40, layer 2)", at(1100));
  const untagged = commitAt(work, "c.txt", "c\n", "eval: a fix (#40)", at(1200));
  const restarted = commitAt(work, "d.txt", "d\n", "eval: a new stack for the issue (#41, layer 1)", at(3000));
  // main has #40's layer 1 as it landed by another PR (another patch, another subject, the same tag), and
  // an earlier stack's #41 layer 1, which the new stack's layer 1 isn't
  git(run, work, "checkout", "-q", "main");
  commitAt(work, "a.txt", "a, reworked\n", "eval: the first step, reworked (#40, layer 1) (#50)", at(2000));
  commitAt(work, "e.txt", "e\n", "types: an old stack (#41, layer 1) (#51)", at(2100));
  git(run, work, "push", "-q", "origin", "main", "pr");
  git(run, work, "fetch", "-q", "origin");
  const cs = ownCommits(run, work, { base: "main", head: "pr" }, knownSubjects(run, work, null), new Set(), knownTags(run, work));
  expect(cs.map(c => [c.sha, c.verdict])).toEqual([[older, "in main? (tag)"], [mine, "pick"], [untagged, "pick"], [restarted, "pick"]]);
  expect(layerTag("x (#2353, layer 4b) (#2741)")).toBe("tag:#2353 layer 4b");
  expect(layerTag("x (#3230)")).toBeNull();
});

test("a PR's own commits skip a stale copy of a lower layer of the batch, by its subject", () => {
  const { work, commit } = fixture();
  git(run, work, "checkout", "-q", "-b", "pr");
  const stale = commit("a.txt", "a\n", "layer one");  // the lower PR has since been rebased: its pick is another commit
  const mine = commit("b.txt", "b\n", "layer two");
  git(run, work, "push", "-q", "origin", "pr");
  git(run, work, "fetch", "-q", "origin");
  const cs = ownCommits(run, work, { base: "main", head: "pr" }, new Set(), new Set(["layer one"]));
  expect(cs.map(c => [c.sha, c.verdict])).toEqual([[stale, "in a lower PR"], [mine, "pick"]]);
});

/** A GitHub that merges by fast-forwarding origin's main to the PR's branch (the tree is what counts). */
function fakeHub(origin: string, work: string, prs: Map<number, PrInfo>, stacks: Stack[]): Hub & { calls: string[] } {
  const calls: string[] = [];
  const mergeInto = (n: number) => {
    const p = prs.get(n)!;
    const tmp = tempDir("hub-");
    git(run, tmp, "clone", "-q", origin, "c");
    const c = join(tmp, "c");
    git(run, c, "config", "user.name", "t"); git(run, c, "config", "user.email", "t@t");
    git(run, c, "fetch", "-q", "origin", p.head);
    git(run, c, "checkout", "-q", "main");
    git(run, c, "merge", "-q", "--squash", "FETCH_HEAD");
    git(run, c, "commit", "-q", "-m", `${p.title} (#${n})`);
    git(run, c, "push", "-q", "origin", "main");
    prs.set(n, { ...p, state: "closed", merged: true });
  };
  void work;
  return {
    calls,
    pr: n => ({ ...prs.get(n)! }),
    stacks: () => stacks,
    retarget: (n, base) => { calls.push(`retarget ${n}`); prs.set(n, { ...prs.get(n)!, base }); return { ok: true, message: "" }; },
    ready: n => { calls.push(`ready ${n}`); prs.set(n, { ...prs.get(n)!, draft: false }); },
    squash: (n) => { calls.push(`squash ${n}`); mergeInto(n); return { ok: true, message: "Pull Request successfully merged" }; },
    stackMerge: top => { calls.push(`stack ${top}`); for (const s of stacks) for (const p of s.prs) { if (prs.get(p.number)?.state === "open") mergeInto(p.number); if (p.number === top) break; } return "merged"; },
    unstack: s => { calls.push(`unstack ${s}`); },
    link: ps => { calls.push(`link ${ps.join(",")}`); },
  };
}

test("landing: drafts readied, bases retargeted, main ends at the tested tree; a changed PR stops it", () => {
  const { origin, work, commit } = fixture();
  git(run, work, "checkout", "-q", "-b", "p1", "origin/main");
  const c1 = commit("x.txt", "x\n", "one");
  git(run, work, "checkout", "-q", "-b", "p2");
  const c2 = commit("y.txt", "y\n", "two");
  git(run, work, "push", "-q", "origin", "p1", "p2");
  const tested = c2;
  const info = (number: number, head: string, base: string, draft = false): PrInfo => ({ number, head, base, draft, state: "open", merged: false, title: `pr ${number}` });
  const prs = new Map([[1, info(1, "p1", "main")], [2, info(2, "p2", "p1", true)]]);
  const hub = fakeHub(origin, work, prs, []);
  const wt = join(work, "..", "wt");
  git(run, work, "worktree", "add", "-q", "--detach", wt, "origin/main");
  const lines: string[] = [];
  const env = { run, worktree: wt, hub, sleep: () => {}, log: (l: string) => lines.push(l), recorded: (n: number) => [n === 1 ? c1 : c2], currentPicks: (n: number) => [n === 1 ? c1 : c2], own: () => true };
  // a PR whose commits now differ from what was recorded and don't replay to the tested tree: nothing is pushed
  expect(land({ ...env, recorded: () => ["0000"], currentPicks: () => [c2] }, tested, [[1, [c1]], [2, [c2]]])).toBe(false);
  expect(hub.calls).toEqual([]);
  // recorded as the patch ids land compares
  const pid = (c: string) => run(["git", "patch-id", "--stable"], work, run(["git", "show", c], work).stdout).stdout.split(" ")[0]!;
  expect(land({ ...env, recorded: n => [pid(n === 1 ? c1 : c2)] }, tested, [[1, [c1]], [2, [c2]]])).toBe(true);
  expect(hub.calls).toEqual(["squash 1", "ready 2", "retarget 2", "squash 2"]);
  expect(lines.at(-1)).toContain("MERGE OK");
});

test("a stack merges once GitHub knows its rebuilt layers mergeable", () => {
  const { origin, work, commit } = fixture();
  git(run, work, "checkout", "-q", "-b", "s1", "origin/main");
  const c1 = commit("x.txt", "x\n", "one");
  git(run, work, "checkout", "-q", "-b", "s2");
  const c2 = commit("y.txt", "y\n", "two");
  git(run, work, "push", "-q", "origin", "s1", "s2");
  const info = (number: number, head: string, base: string): PrInfo => ({ number, head, base, draft: false, state: "open", merged: false, title: `pr ${number}` });
  const prs = new Map([[1, info(1, "s1", "main")], [2, info(2, "s2", "s1")]]);
  const hub = fakeHub(origin, work, prs, [stack(10, [[1, "open"], [2, "open"]])]);
  // GitHub answers null for a while after the push (the first four asks are the checks before it), then true
  let asked = 0;
  const pr = hub.pr;
  hub.pr = n => ({ ...pr(n), mergeable: ++asked > 8 ? true : null });
  const wt = join(work, "..", "wt");
  git(run, work, "worktree", "add", "-q", "--detach", wt, "origin/main");
  const pid = (c: string) => run(["git", "patch-id", "--stable"], work, run(["git", "show", c], work).stdout).stdout.split(" ")[0]!;
  let sleeps = 0;
  const env = { run, worktree: wt, hub, sleep: () => { sleeps++; }, log: () => {}, recorded: (n: number) => [pid(n === 1 ? c1 : c2)], currentPicks: (n: number) => [n === 1 ? c1 : c2], own: () => true };
  expect(land(env, c2, [[1, [c1]], [2, [c2]]])).toBe(true);
  expect(hub.calls).toEqual(["stack 2"]);
  expect(sleeps).toBeGreaterThanOrEqual(5);
});

test("landing goes on past a rebase whose commits replay to the tested tree, and stops on a real change", () => {
  const { origin, work, commit } = fixture();
  // main: a three-line file; the PR, first on an older main, edits line 1
  git(run, work, "checkout", "-q", "-b", "old", "origin/main");
  commit("f.txt", "one\ntwo\nthree\n", "base");
  git(run, work, "checkout", "-q", "-b", "p1");
  const original = commit("f.txt", "ONE\ntwo\nthree\n", "edit one");
  // main moves on: line 2 changes, so the rebased patch has other context and another patch id
  git(run, work, "checkout", "-q", "old");
  commit("f.txt", "one\nTWO\nthree\n", "main edits two");
  git(run, work, "push", "-q", "-f", "origin", "HEAD:main");
  git(run, work, "fetch", "-q", "origin");
  git(run, work, "checkout", "-q", "-b", "tested-branch", "origin/main");
  const tested = commit("f.txt", "ONE\nTWO\nthree\n", "edit one (tested copy)");
  git(run, work, "checkout", "-q", "-b", "rebased", "origin/main");
  const rebased = commit("f.txt", "ONE\nTWO\nthree\n", "edit one");
  const changed = commit("f.txt", "ONE\nTWO\nTHREE\n", "and three");
  git(run, work, "push", "-q", "origin", "rebased:p1");
  const pid = (c: string) => run(["git", "patch-id", "--stable"], work, run(["git", "show", c], work).stdout).stdout.split(" ")[0]!;
  expect(pid(original)).not.toBe(pid(rebased));
  const prs = new Map([[1, { number: 1, head: "p1", base: "main", draft: false, state: "open", merged: false, title: "pr 1" } as PrInfo]]);
  const wt = join(work, "..", "wt");
  git(run, work, "worktree", "add", "-q", "--detach", wt, "origin/main");
  const lines: string[] = [];
  const env = (picks: string[]) => ({ run, worktree: wt, hub: fakeHub(origin, work, prs, []), sleep: () => {}, log: (l: string) => lines.push(l), recorded: () => [pid(original)], currentPicks: () => picks, own: () => true });
  // a real change since assembly: stop, nothing pushed
  const stopped = env([rebased, changed]);
  expect(land(stopped, tested, [[1, [tested]]])).toBe(false);
  expect(stopped.hub.calls).toEqual([]);
  // only rebased: it replays to the tested tree, and lands
  const going = env([rebased]);
  expect(land(going, tested, [[1, [tested]]])).toBe(true);
  expect(lines.join("\n")).toContain("replayed give the tested tree");
});

test("another author's PR lands as it stands: a fixup pushed as a fast-forward, the squash pinned, no force", () => {
  const { origin, work, commit } = fixture();
  git(run, work, "checkout", "-q", "-b", "theirs", "origin/main");
  const c1 = commit("x.txt", "x\n", "their layer");
  git(run, work, "push", "-q", "origin", "theirs");
  const theirHead = c1;
  // the batch: their commit, then a fixup of the batch's own
  git(run, work, "checkout", "-q", "-b", "batch", "origin/main");
  run(["git", "cherry-pick", c1], work);
  const fix = commit("x.txt", "x, fixed\n", "fixup for their layer");
  const prs = new Map([[5, { number: 5, head: "napes/abc/theirs", base: "main", draft: false, state: "open", merged: false, title: "pr 5" } as PrInfo]]);
  git(run, work, "push", "-q", "origin", "theirs:napes/abc/theirs");
  const hub = fakeHub(origin, work, prs, []);
  const pins: (string | undefined)[] = [];
  const squash = hub.squash;
  hub.squash = (n, t, sha) => { pins.push(sha); return squash(n, t, sha); };
  const wt = join(work, "..", "wt");
  git(run, work, "worktree", "add", "-q", "--detach", wt, "origin/main");
  const pid = (c: string) => run(["git", "patch-id", "--stable"], work, run(["git", "show", c], work).stdout).stdout.split(" ")[0]!;
  const lines: string[] = [];
  const env = { run, worktree: wt, hub, sleep: () => {}, log: (l: string) => lines.push(l), recorded: () => [pid(c1)], currentPicks: () => [c1] };
  // a linked stack holding their branch is refused, before anything is pushed
  const stacked = { ...env, hub: { ...hub, stacks: () => [stack(9, [[5, "open"]])] } };
  expect(land(stacked, fix, [[5, [c1, fix]]])).toBe(false);
  expect(lines.join("\n")).toContain("never rewrites");
  // a linked stack of their PRs alone, with no fixup, merges as it stands
  const asIs = { ...env, hub: { ...hub, stacks: () => [stack(9, [[5, "open"]])], stackMerge: (top: number) => { pins.push(`stack ${top}`); return "merged"; }, pr: (n: number) => ({ ...hub.pr(n), merged: true }) } };
  expect(land(asIs, c1, [[5, [c1]]])).toBe(false); // main never got c1: the tree check stops it
  expect(pins).toEqual(["stack 5"]);
  pins.length = 0;
  expect(land(env, fix, [[5, [c1, fix]]])).toBe(true);
  // their branch moved forward only: its old head is an ancestor of the pinned one
  expect(pins.length).toBe(1);
  expect(run(["git", "merge-base", "--is-ancestor", theirHead, pins[0]!], work).status).toBe(0);
  expect(lines.join("\n")).toContain("a fast-forward");
  expect(lines.at(-1)).toContain("MERGE OK");
});

test("a module one layer deletes and another still imports (B36's crate_size)", () => {
  const { work, commit } = fixture();
  commit("tools/python/crate_size.py", "def crates():\n    return []\n", "define");
  commit("tools/typescript/lib/sizes.ts", "export const n = 1;\n", "define ts");
  git(run, work, "push", "-q", "origin", "HEAD:main");
  git(run, work, "fetch", "-q", "origin");
  commit("tools/python/mutants.py", "from crate_size import crates\n", "a layer imports it");
  commit("tools/typescript/src/use.ts", 'import { n } from "../lib/sizes.ts";\n', "and in ts");
  git(run, work, "rm", "-q", "tools/python/crate_size.py", "tools/typescript/lib/sizes.ts");
  git(run, work, "commit", "-qm", "a layer retires them");
  expect(deletedButImported(run, work, "origin/main").map(f => f.detail)).toEqual([
    "tools/python/crate_size.py: tools/python/mutants.py:1:from crate_size import crates",
    'tools/typescript/lib/sizes.ts: tools/typescript/src/use.ts:1:import { n } from "../lib/sizes.ts";',
  ]);
  commit("tools/python/mutants.py", "from crate_dirs import crates\n", "fixed");
  commit("tools/typescript/src/use.ts", "export const m = 2;\n", "fixed ts");
  expect(deletedButImported(run, work, "origin/main")).toEqual([]);
});

test("a symbolic link or node_modules a batch adds (B41's node_modules link)", () => {
  const { work, commit } = fixture();
  git(run, work, "push", "-q", "origin", "HEAD:main");
  git(run, work, "fetch", "-q", "origin");
  commit("tools/a.ts", "export const a = 1;\n", "a file is fine");
  expect(strayFiles(run, work, "origin/main")).toEqual([]);
  symlinkSync("/nowhere/node_modules", join(work, "tools", "node_modules"));
  git(run, work, "add", "tools/node_modules");
  git(run, work, "commit", "-qm", "a stray link");
  commit("x/node_modules/p.js", "1\n", "a stray package file");
  expect(strayFiles(run, work, "origin/main")).toEqual([
    { check: "symbolic link added", detail: "tools/node_modules" },
    { check: "node_modules added", detail: "x/node_modules/p.js" },
  ]);
});

test("two layers that each add a builtin: the table merges by rows, and its outputs are regenerated, not merged", () => {
  const { work, commit } = fixture();
  const put = (f: string, t: string) => { mkdirSync(join(work, f, ".."), { recursive: true }); writeFileSync(join(work, f), t); };
  // A fake generator: the output lists the table's rows, and counts them (a line both layers change).
  put("tools/typescript/src/builtins_table.ts", [
    'import { readFileSync, writeFileSync } from "node:fs";',
    'if (process.argv.includes("--outputs")) { console.log(JSON.stringify({ table: "t.tsv", outputs: ["out.txt"] })); process.exit(0); }',
    'const rows = readFileSync("t.tsv", "utf8").trim().split("\\n");',
    'writeFileSync("out.txt", rows.join("\\n") + `\\ncount ${rows.length}\\n`);',
  ].join("\n") + "\n");
  put("t.tsv", "a\n");
  put("out.txt", "a\ncount 1\n");
  git(run, work, "add", ".");
  git(run, work, "commit", "-q", "-m", "table");
  git(run, work, "push", "-q", "origin", "HEAD:main");
  git(run, work, "checkout", "-q", "-b", "layer");
  put("t.tsv", "a\nc\n");
  git(run, work, "add", "t.tsv");
  const addC = commit("out.txt", "a\nc\ncount 2\n", "adds c");
  git(run, work, "checkout", "-q", "-b", "batch", "main");
  put("t.tsv", "a\nb\n");
  git(run, work, "add", "t.tsv");
  commit("out.txt", "a\nb\ncount 2\n", "adds b");
  // The table conflicts too without the rows driver: resolveText keeps both added rows.
  const r = pickAll(run, work, [addC]);
  expect(r.stoppedAt).toBeNull();
  expect(readFileSync(join(work, "t.tsv"), "utf8")).toBe("a\nb\nc\n");
  expect(readFileSync(join(work, "out.txt"), "utf8")).toBe("a\nb\nc\ncount 3\n");
  expect(r.notes.join("\n")).toContain("regenerated 1 output(s)");
  expect(git(run, work, "status", "--porcelain")).toBe("");
});

test("a generated file both layers changed keeps one side, and its generator reruns on the merged inputs (#3390)", () => {
  const { work, commit } = fixture();
  const put = (f: string, t: string) => { mkdirSync(join(work, f, ".."), { recursive: true }); writeFileSync(join(work, f), t); };
  // A fake generated.ts: `--fix` rewrites gen.out from the prelude-like input's blocks, and counts them.
  put("tools/typescript/src/generated.ts", [
    'import { readFileSync, writeFileSync } from "node:fs";',
    'if (!process.argv.includes("--fix")) process.exit(2);',
    'const blocks = readFileSync("in.jl", "utf8").trim().split("\\n");',
    'writeFileSync("gen.out", blocks.join("\\n") + `\\ncount ${blocks.length}\\n`);',
  ].join("\n") + "\n");
  put(".gitattributes", "gen.out merge=generated\n");
  put("in.jl", "a\n");
  put("gen.out", "a\ncount 1\n");
  git(run, work, "add", ".");
  git(run, work, "commit", "-q", "-m", "prelude");
  git(run, work, "push", "-q", "origin", "HEAD:main");
  git(run, work, "checkout", "-q", "-b", "layer");
  put("in.jl", "a\nc\n");
  git(run, work, "add", "in.jl");
  const addC = commit("gen.out", "a\nc\ncount 2\n", "adds c");
  git(run, work, "checkout", "-q", "-b", "batch", "main");
  put("in.jl", "a\nb\n");
  git(run, work, "add", "in.jl");
  commit("gen.out", "a\nb\ncount 2\n", "adds b");
  expect(generatedOf(run, work, ["gen.out", "in.jl"])).toEqual(["gen.out"]);
  const r = pickAll(run, work, [addC]);
  expect(r.stoppedAt).toBeNull();
  expect(readFileSync(join(work, "in.jl"), "utf8")).toBe("a\nb\nc\n");
  expect(readFileSync(join(work, "gen.out"), "utf8")).toBe("a\nb\nc\ncount 3\n");
  expect(r.notes.join("\n")).toContain("generated files: regenerated 1");
  expect(git(run, work, "status", "--porcelain")).toBe("");
});

test("a pick's regeneration stages only generated outputs, and stops on any other change (#3417)", () => {
  const { work, commit } = fixture();
  const put = (f: string, t: string) => { mkdirSync(join(work, f, ".."), { recursive: true }); writeFileSync(join(work, f), t); };
  put("tools/typescript/src/generated.ts", [
    'import { readFileSync, writeFileSync } from "node:fs";',
    'writeFileSync("gen.out", readFileSync("in.jl", "utf8") + "gen\\n");',
  ].join("\n") + "\n");
  put(".gitattributes", "gen.out merge=generated\n");
  put("in.jl", "a\n");
  put("gen.out", "a\ngen\n");
  put("other.txt", "x\n");
  git(run, work, "add", ".");
  git(run, work, "commit", "-q", "-m", "prelude");
  put("in.jl", "a\nb\n");
  git(run, work, "add", "in.jl");
  const c = commit("gen.out", "stale\n", "adds b, with a stale output");
  // The generator's output alone: staged and amended into the commit.
  expect(regenerateGenerated(run, work, c, true).ok).toBe(true);
  expect(git(run, work, "show", "HEAD:gen.out")).toBe("a\nb\ngen");
  expect(git(run, work, "status", "--porcelain")).toBe("");
  // A stray edit beside it: nothing is staged, and the pick stops with the file named.
  put("in.jl", "a\nb\nc\n");
  git(run, work, "add", "in.jl");
  const d = commit("gen.out", "stale\n", "adds c");
  put("other.txt", "stray\n");
  const r = regenerateGenerated(run, work, d, true);
  expect(r.ok).toBe(false);
  expect(r.notes.join("\n")).toContain("other.txt");
  expect(git(run, work, "show", "HEAD:gen.out")).toBe("stale");
  expect(git(run, work, "show", "HEAD:other.txt")).toBe("x");
});

test("the tool refuses a shell in another checkout than its own (B58)", () => {
  const { work } = fixture();
  expect(otherCheckout(work, work)).toBeNull();
  expect(otherCheckout(join(work, "."), work)).toBeNull();
  const other = fixture().work;
  expect(otherCheckout(other, work)).not.toBeNull();
});

test("a fetch that loses a ref race with another fetch is tried again (B58)", () => {
  let calls = 0;
  const racy: Runner = (cmd) => {
    calls++;
    return calls < 3 ? { status: 1, stdout: "", stderr: "error: fetching ref refs/remotes/origin/main failed: incorrect old value provided" } : { status: 0, stdout: "ok\n", stderr: "" };
  };
  expect(git(racy, ".", "fetch", "-q", "origin")).toBe("ok");
  expect(calls).toBe(3);
  // Any other failure, or any other command, fails at once.
  calls = 0;
  expect(() => git(racy, ".", "push", "origin")).toThrow(/incorrect old value/);
  expect(calls).toBe(1);
});

test("an import of a name its module no longer defines (B59's all_by)", () => {
  const { work, commit } = fixture();
  commit("crates/x/types/specs/Order.antt", "pub every : (ℕ → Bool) → List ℕ → Bool\nevery p xs = true\n", "main has every, not all_by");
  commit("crates/x/types/specs/Ops.antt", "pub from Rattle.types.specs.Order use every as all_of\n", "a re-export");
  commit("crates/x/types/specs/Opened.antt", "unfoldable pub from Rattle.types.specs.Order use every as opened\n", "a re-export with a modifier (#4408)");
  git(run, work, "push", "-q", "origin", "HEAD:main");
  git(run, work, "fetch", "-q", "origin");
  commit("crates/x/types/lemmas/G.antt", [
    "from Rattle.types.specs.Order use every,",
    "    all_by",
    "from Rattle.types.specs.Ops use all_of",
    "from Rattle.types.specs.Opened use opened",
    "from Rattle.types.crate.needs use some-goal",
    "from std.Option use some",
    "f : ℕ",
  ].join("\n") + "\n", "a layer written against the old name");
  expect(importedButUndefined(run, work, "origin/main").map(f => f.detail.split(":")[0])).toEqual(["`all_by` from Rattle.types.specs.Order"]);
  commit("crates/x/types/lemmas/G.antt", "from Rattle.types.specs.Order use every\n", "fixed");
  expect(importedButUndefined(run, work, "origin/main")).toEqual([]);
});

test("a lemma module's file is its crate's lemmas/, and a private import doesn't export (B60's and-l)", () => {
  expect(moduleFiles("Rattle.types.specs.Lemmas.Atoms", ["crates/v/types/lemmas/Atoms.antt", "crates/v/types/specs/Atoms.antt"]))
    .toEqual(["crates/v/types/lemmas/Atoms.antt"]);
  expect(moduleFiles("Rattle.types.specs.Atoms", ["crates/v/types/lemmas/Atoms.antt", "crates/v/types/specs/Atoms.antt"]))
    .toEqual(["crates/v/types/specs/Atoms.antt"]);
  const { work, commit } = fixture();
  commit("crates/r/facts/lemmas/Cases.antt", "pub and-l : ℕ\nand-l = 0\n", "facts has and-l");
  commit("crates/v/types/lemmas/Atoms.antt", "pub and-l : ℕ\nand-l = 0\npub below-l : ℕ\nbelow-l = 0\n", "types has its own copy");
  commit("crates/v/types/lemmas/Sub.antt", "from Rattle.types.specs.Lemmas.Atoms use below-l, and-l\n", "main's importer of the copy");
  git(run, work, "push", "-q", "origin", "HEAD:main");
  git(run, work, "fetch", "-q", "origin");
  // The batch moves the copy to facts, leaving a private import, and adds an importer of its own.
  commit("crates/v/types/lemmas/Atoms.antt", "from Rattle.facts.specs.Lemmas.Cases use and-l\npub below-l : ℕ\nbelow-l = 0\n", "the copy goes");
  commit("crates/v/types/lemmas/Od.antt", "from Rattle.types.specs.Lemmas.Atoms use below-l,\n    and-l\nfrom Rattle.facts.specs.Lemmas.Cases use and-l\n", "a new layer");
  expect(importedButUndefined(run, work, "origin/main").map(f => f.detail.split(": ").slice(0, 2).join(": "))).toEqual([
    "`and-l` from Rattle.types.specs.Lemmas.Atoms: crates/v/types/lemmas/Od.antt",
    "`and-l` from Rattle.types.specs.Lemmas.Atoms: crates/v/types/lemmas/Sub.antt",
  ]);
  // Fixing the new layer still leaves main's importer, which the batch broke.
  commit("crates/v/types/lemmas/Od.antt", "from Rattle.types.specs.Lemmas.Atoms use below-l\nfrom Rattle.facts.specs.Lemmas.Cases use and-l\n", "fixed");
  expect(importedButUndefined(run, work, "origin/main").map(f => f.detail.split(": ").slice(0, 2).join(": "))).toEqual([
    "`and-l` from Rattle.types.specs.Lemmas.Atoms: crates/v/types/lemmas/Sub.antt",
  ]);
  commit("crates/v/types/lemmas/Sub.antt", "from Rattle.types.specs.Lemmas.Atoms use below-l\nfrom Rattle.facts.specs.Lemmas.Cases use and-l\n", "fixed too");
  expect(importedButUndefined(run, work, "origin/main")).toEqual([]);
});

test("a definition whose brackets don't balance, as two layers' arms in one cond chain leave it (B60's call)", () => {
  const text = [
    "-- a comment (with an open bracket",
    "pub call : ℕ → ℕ",
    "call n = cond (eqb n 1) (bytes \"(\")",
    "  (cond (eqb n 2) b",
    "  (cond (eqb n 3) c",
    "  d)",
    "pub ok : List ℕ",
    "ok = [",
    "  1, 2",
    "]",
    "rec = record {",
    "  a = (b)",
    "}",
  ].join("\n");
  expect(unbalancedAntt(text)).toEqual([{ line: 3, name: "call n =", open: 1 }]);
  expect(unbalancedAntt(text.replace("  d)", "  d))"))).toEqual([]);
});

test("presubmit wait lifts the mutant sample's warnings, and no other line (#2366)", () => {
  const log = [
    "6 crate(s) changed since origin/main, 3 sampled, in 518 s",
    "  note: types: 2 of its mutants not built, since the budget is spent",
    "\x1b[0mwarning: mutant sample: eval: skipped, since the budget is spent",
    "warning: mutant sample: cli: none of its 2 mutant(s) built, since the budget is spent",
    "warning: skipped, since tools/shell/julia_probe.sh finds no Julia 1.14.0-rc1",
    "WARNING: some Bazel warning",
  ].join("\n");
  expect(liftedWarnings(log)).toEqual([
    "warning: mutant sample: eval: skipped, since the budget is spent",
    "warning: mutant sample: cli: none of its 2 mutant(s) built, since the budget is spent",
  ]);
});

// ---- Stale ports (#2015), from 12-25's three cases. Each batch commit is made with `commit -C ORIGINAL`, as a
// hand-resolved pick is: the original's author time and subject, the resolution's tree.

/** `range --record`'s origins for these PR commits. */
const originsOf = (work: string, shas: string[]) => new Map(shas.map(o => [commitKey(run, work, o), o]));

function gitRm(work: string, msg: string, ...files: string[]): string {
  git(run, work, "rm", "-q", ...files);
  git(run, work, "commit", "-qm", msg);
  return git(run, work, "rev-parse", "HEAD");
}

test("a port that drops a change main made after the layer's base (#1907's binary_check.py)", () => {
  const { work, commit } = fixture();
  commit("tools/python/binary_check.py", "def check(): pass\n", "binary_check");
  git(run, work, "push", "-q", "origin", "HEAD:main");
  git(run, work, "checkout", "-q", "-b", "port");
  writeFileSync(join(work, "binary_check.ts"), "export function check() {}\n");
  git(run, work, "add", "binary_check.ts");
  const port = gitRm(work, "binary_check: port to TypeScript", "tools/python/binary_check.py");
  git(run, work, "checkout", "-q", "main");
  const endless = commit("tools/python/binary_check.py", "def check(): pass\nENDLESS = 1\n", "binary_check: the streaming ENDLESS check");
  git(run, work, "push", "-q", "origin", "HEAD:main");
  git(run, work, "fetch", "-q", "origin");
  // The pick stops on the deletion (modify/delete), and the hand repair takes the layer's side.
  git(run, work, "checkout", "-q", "-b", "batch", "origin/main");
  expect(run(["git", "cherry-pick", port], work).status).not.toBe(0);
  git(run, work, "rm", "-q", "tools/python/binary_check.py");
  git(run, work, "commit", "-q", "-C", port);
  const found = stalePorts(run, work, "origin/main", originsOf(work, [port]));
  expect(found.map(f => f.check)).toEqual(["stale port"]);
  expect(found[0]!.detail).toContain("(binary_check: port to TypeScript) deletes tools/python/binary_check.py, which changed after the layer's base");
  expect(found[0]!.detail).toContain(`drops ${endless.slice(0, 7)}`);
  expect(found[0]!.detail).toContain("the streaming ENDLESS check");
  // A batch commit says the repair is made.
  commit("binary_check.ts", "export function check() {}\nexport const ENDLESS = 1;\n", "binary_check.ts: ENDLESS\n\nRepaired: tools/python/binary_check.py");
  expect(stalePorts(run, work, "origin/main", originsOf(work, [port]))).toEqual([]);
});

test("an edit to a file an earlier layer deleted or moved (#1931's crate_size_test.py)", () => {
  const { work, commit } = fixture();
  commit("tools/python/crate_size_test.py", "def test(): pass\n", "crate_size_test");
  commit("tools/python/old_name.py", "x = 1\n", "old_name");
  git(run, work, "push", "-q", "origin", "HEAD:main");
  git(run, work, "checkout", "-q", "-b", "a");
  writeFileSync(join(work, "tools/python/crate_dirs_test.py"), "def test_dirs(): pass\n");
  git(run, work, "add", "tools/python/crate_dirs_test.py");
  const retire = gitRm(work, "crate_dirs_test replaces crate_size_test", "tools/python/crate_size_test.py");
  git(run, work, "mv", "tools/python/old_name.py", "tools/python/new_name.py");
  git(run, work, "commit", "-qm", "rename old_name");
  const rename = git(run, work, "rev-parse", "HEAD");
  git(run, work, "checkout", "-q", "-b", "b", "main");
  const edit = commit("tools/python/crate_size_test.py", "def test(): assert True\n", "crate_size_test: a sharper test");
  const edit2 = commit("tools/python/old_name.py", "x = 2\n", "old_name: x is 2");
  git(run, work, "checkout", "-q", "-b", "batch", "main");
  for (const o of [retire, rename]) expect(run(["git", "cherry-pick", o], work).status).toBe(0);
  // Each pick of b's stops; the repairs leave the edits out.
  for (const o of [edit, edit2]) git(run, work, "commit", "-q", "--allow-empty", "-C", o);
  const found = stalePorts(run, work, "origin/main", originsOf(work, [retire, rename, edit, edit2]));
  expect(found.map(f => f.check)).toEqual(["edit to a moved or deleted file", "edit to a moved or deleted file"]);
  expect(found[0]!.detail).toMatch(/\(crate_size_test: a sharper test\) edits tools\/python\/crate_size_test\.py, which was deleted by \w+ \(crate_dirs_test replaces crate_size_test\): port the edit there$/);
  expect(found[1]!.detail).toMatch(/\(old_name: x is 2\) edits tools\/python\/old_name\.py, which was moved to tools\/python\/new_name\.py by \w+ \(rename old_name\)/);
});

test("a file two layers move or delete differently (#1895's convert_unsigned.jl)", () => {
  const { work, commit } = fixture();
  commit("tests/unsupported/convert_unsigned.jl", "println(UInt8(1))\n", "convert_unsigned");
  git(run, work, "push", "-q", "origin", "HEAD:main");
  git(run, work, "checkout", "-q", "-b", "x");
  mkdirSync(join(work, "tests/run"));
  git(run, work, "mv", "tests/unsupported/convert_unsigned.jl", "tests/run/convert_unsigned.jl");
  git(run, work, "commit", "-qm", "convert_unsigned runs now");
  const move = git(run, work, "rev-parse", "HEAD");
  git(run, work, "checkout", "-q", "-b", "y", "main");
  const drop = gitRm(work, "drop convert_unsigned", "tests/unsupported/convert_unsigned.jl");
  git(run, work, "checkout", "-q", "-b", "batch", "main");
  expect(run(["git", "cherry-pick", move], work).status).toBe(0);
  git(run, work, "commit", "-q", "--allow-empty", "-C", drop);
  const found = stalePorts(run, work, "origin/main", originsOf(work, [move, drop]));
  expect(found.map(f => f.check)).toEqual(["moved two ways"]);
  expect(found[0]!.detail).toMatch(/^tests\/unsupported\/convert_unsigned\.jl: \w+ \(convert_unsigned runs now\) moves it to tests\/run\/convert_unsigned\.jl; \w+ \(drop convert_unsigned\) deletes it$/);
});

test("a move that took an earlier layer's edit with it is no stale port", () => {
  const { work, commit } = fixture();
  commit("a/f.jl", "1\n2\n3\n", "f");
  git(run, work, "push", "-q", "origin", "HEAD:main");
  git(run, work, "checkout", "-q", "-b", "e");
  const edit = commit("a/f.jl", "1\n2\n3\n4\n", "f gains 4");
  git(run, work, "checkout", "-q", "-b", "m", "main");
  mkdirSync(join(work, "b"));
  git(run, work, "mv", "a/f.jl", "b/f.jl");
  git(run, work, "commit", "-qm", "move f");
  const move = git(run, work, "rev-parse", "HEAD");
  git(run, work, "checkout", "-q", "-b", "batch", "main");
  for (const o of [edit, move]) expect(run(["git", "cherry-pick", o], work).status).toBe(0);
  expect(readFileSync(join(work, "b/f.jl"), "utf8")).toBe("1\n2\n3\n4\n");
  expect(stalePorts(run, work, "origin/main", originsOf(work, [edit, move]))).toEqual([]);
});

test("land PR=TOP fills in the PR's lower commits and the batch's fixup on them, and lands the tested tree (#2427)", () => {
  const { origin, work, commit } = fixture();
  git(run, work, "checkout", "-q", "-b", "p1", "origin/main");
  const a1 = commit("a.txt", "a\n", "a: one");
  const a2 = commit("a.txt", "a\nb\n", "a: two");
  git(run, work, "checkout", "-q", "-b", "p2", "origin/main");
  const b1 = commit("b.txt", "b\n", "b: one");
  git(run, work, "push", "-q", "origin", "p1", "p2");
  const pid = (c: string) => run(["git", "patch-id", "--stable"], work, run(["git", "show", c], work).stdout).stdout.split(" ")[0]!;
  // The batch: p1's two picks, a fixup on them, then p2's pick, resolved by hand (a new patch id, the same key).
  git(run, work, "checkout", "-q", "-b", "batch", "origin/main");
  for (const c of [a1, a2]) git(run, work, "cherry-pick", c);
  const fix = commit("a.txt", "a\nb\nfixed\n", "batch fixup for p1");
  writeFileSync(join(work, "b.txt"), "b, resolved\n");
  git(run, work, "add", "b.txt");
  git(run, work, "commit", "-q", "-C", b1);
  const [p1a, p1b] = git(run, work, "rev-list", "--reverse", "origin/main..batch~2").split("\n");
  const p2 = git(run, work, "rev-parse", "HEAD");
  const tested = p2;
  const recorded = (n: number) => (n === 1 ? [a1, a2] : [b1]).map(pid);
  const keysOf = (n: number) => new Set((n === 1 ? [a1, a2] : [b1]).map(c => commitKey(run, work, c)));
  const fill = (plan: [number, string[]][]) => fillPlan(run, work, "origin/main", tested, plan, recorded, keysOf);
  // Each PR's top alone: the rest filled in.
  const f = fill([[1, [fix.slice(0, 10)]], [2, [p2.slice(0, 10)]]]);
  expect(f.error).toBeNull();
  expect(f.plan).toEqual([[1, [p1a!, p1b!, fix]], [2, [p2]]]);
  expect(f.notes).toEqual([`#1=${[p1a!, p1b!, fix].map(c => c.slice(0, 10)).join(",")}: its 3 commit(s) in the batch, up to the one given`]);
  // The full list as given needs nothing; a different list, another PR's commit, or one outside the batch stops it.
  expect(fill([[1, [p1a!, p1b!, fix]], [2, [p2]]]).notes).toEqual([]);
  expect(fill([[1, [p1b!]], [2, [p2]]]).error).toContain("#1: given");
  expect(fill([[1, [fix, p2]], [2, [p2]]]).error).toContain(`${p2.slice(0, 10)} is #2's`);
  // p2's original commit isn't the batch's: its hand-resolved pick is.
  expect(fill([[1, [fix]], [2, [b1]]]).error).toContain("#2: " + b1.slice(0, 10) + " isn't in the batch");
  // Landed with the filled-in plan, main ends at the tested tree.
  const info = (number: number, head: string): PrInfo => ({ number, head, base: "main", draft: false, state: "open", merged: false, title: `pr ${number}` });
  const hub = fakeHub(origin, work, new Map([[1, info(1, "p1")], [2, info(2, "p2")]]), []);
  const wt = join(work, "..", "wt");
  git(run, work, "worktree", "add", "-q", "--detach", wt, "origin/main");
  const lines: string[] = [];
  const env = { run, worktree: wt, hub, sleep: () => {}, log: (l: string) => lines.push(l), recorded, currentPicks: (n: number) => n === 1 ? [a1, a2] : [b1], own: () => true };
  expect(land(env, tested, f.plan)).toBe(true);
  expect(lines.at(-1)).toContain("MERGE OK");
});

test("a lane's last fresh presubmit, and whether one is due (#2253)", () => {
  const ledger = [
    "2026-12-25T08:00:00.000Z\t1\tb50\taaaa",
    "2026-12-26T02:00:00.000Z\t2\tl2-b7\tbbbb",
    "2026-12-26T04:00:00.000Z\t1\tb62\tcccc",
    "",
  ].join("\n");
  const now = new Date("2026-12-26T10:00:00Z");
  expect(lastFresh(ledger, "1", now)).toEqual({ at: "2026-12-26T04:00:00.000Z", name: "b62", hours: 6 });
  expect(lastFresh(ledger, "3", now)).toBeNull();
  expect(freshNote(ledger, "1", now, false)).toBe("lane 1: last fresh pass b62, 6.0 h ago (2026-12-26T04:00:00.000Z)");
  expect(freshNote(ledger, "1", new Date("2026-12-27T05:00:00Z"), false)).toContain("lane 1: no fresh pass in 24 h (b62, 25.0 h ago");
  expect(freshNote("", "2", now, false)).toBe("lane 2: no fresh pass in 24 h (none recorded): run this batch's presubmit with PRESUBMIT_FRESH=1 (#2253; META_CYCLE.md)");
  expect(freshNote(ledger, "2", now, true)).toContain("lane 2: a fresh run (PRESUBMIT_FRESH=1)");
});

test("a module deleted from a package is matched through its package, not by its stem (L2-B21's difftest_gens/types.py)", () => {
  const { work, commit } = fixture();
  commit("tools/python/difftest_gens/types.py", "def gen(): pass\n", "types gens");
  commit("tools/python/difftest_gens/eval.py", "def gen(): pass\n", "eval gens");
  commit("tools/python/difftest_gens/common.py", "x = 1\n", "common");
  commit("tools/python/mutants_test.py", "import types\nimport eval_tools\n", "stdlib types");
  git(run, work, "push", "-q", "origin", "HEAD:main");
  git(run, work, "fetch", "-q", "origin");
  git(run, work, "rm", "-q", "tools/python/difftest_gens/types.py", "tools/python/difftest_gens/eval.py");
  git(run, work, "commit", "-qm", "retire the gens");
  // Python's own `types` and an unrelated module aren't the package's.
  expect(deletedButImported(run, work, "origin/main")).toEqual([]);
  // Each way to reach the package's module is found.
  commit("tools/python/difftest.py", "from difftest_gens import common, types\nimport difftest_gens.eval\n", "importers");
  commit("tools/python/difftest_gens/common.py", "from .types import gen\n", "relative importer");
  expect(deletedButImported(run, work, "origin/main").map(f => f.detail)).toEqual([
    "tools/python/difftest_gens/eval.py: tools/python/difftest.py:2:import difftest_gens.eval",
    "tools/python/difftest_gens/types.py: tools/python/difftest.py:1:from difftest_gens import common, types",
    "tools/python/difftest_gens/types.py: tools/python/difftest_gens/common.py:1:from .types import gen",
  ]);
});

test("rangeArgs keeps every PR, with or without --record and --lane", () => {
  expect(rangeArgs(["2401", "2402"], undefined)).toEqual({ record: false, lane: "the coordinator's", prs: [2401, 2402] });
  expect(rangeArgs(["--record", "2401", "2402"], "1")).toEqual({ record: true, lane: "1", prs: [2401, 2402] });
  expect(rangeArgs(["--record", "--lane", "2", "2401"], "1")).toEqual({ record: true, lane: "2", prs: [2401] });
  expect(rangeArgs(["2401", "--lane", "1", "2402"], undefined)).toEqual({ record: false, lane: "1", prs: [2401, 2402] });
});

test("closingCitations: a citation the batch leaves on closed issues only, named with the PR that closes it", () => {
  const closes = new Map([[2601, [2525]], [2621, [2585]]]);
  const cites: [string, number[]][] = [
    ["R1503", [2525]],                 // every issue closed by the batch
    ["R4003", [101, 30]],              // none closed by it
    ["open_type_kinds.jl", [2585, 7]], // closes one, the other already closed
    ["R4001", [2589, 2525]],           // closes one, the other open
    ["R9", []],                        // cites nothing: the static check's
  ];
  const state = new Map([[7, "CLOSED"], [2589, "OPEN"], [101, "CLOSED"], [30, "CLOSED"]]);
  const found = closingCitations(closes, cites, state);
  expect(found.map(f => f.detail.split(" ")[0])).toEqual(["R1503", "open_type_kinds.jl"]);
  expect(found[0]!.detail).toContain("#2525 (closed by #2601)");
  expect(found[1]!.detail).toContain("#2585 (closed by #2621)");
  // GitHub unasked: the other issues count as open, so only a citation the batch closes entirely is reported.
  expect(closingCitations(closes, cites, null).map(f => f.detail.split(" ")[0])).toEqual(["R1503"]);
});

test("messageCloses: GitHub's closing keywords before #N, in a PR body or a commit message (B104's #3328)", () => {
  expect(messageCloses("whose body closed #1503; GitHub closed it")).toEqual([1503]);
  expect(messageCloses("Closes: #12\nfixes #7, Resolved #9 and fix #7")).toEqual([7, 9, 12]);
  // A word between the keyword and the number, or no `#`, closes nothing.
  expect(messageCloses("fixed by #3278; closes issue 1503; enclosed #4")).toEqual([]);
});

test("earlyCloses: an issue a layer closes while a later open PR names it, or a layer that names what it closes (B102's #1503)", () => {
  const batch = [
    { pr: 3159, title: "types, dispatch, eval: static parameters come from the checked choice (#1485, #1503, layer 1)", closes: [1503] },
    { pr: 3278, title: "types: a struct from source is isbits as rc1 computes it (#3260)", closes: [3260] },
    { pr: 3281, title: "eval: Union order by declaring module (#3270)", closes: [3270] },
    { pr: 3290, title: "eval: the last layer (#4100, layer 3)", closes: [41000] },
  ];
  const open = [{ pr: 3160, title: "dispatch: static parameters at the call (#1503, layer 2)" }, { pr: 3999, title: "eval: #32700 elsewhere" }];
  const notes = earlyCloses(batch, open);
  // #3290 closes an issue its title doesn't name: not noted. #3281's #3270 isn't #32700.
  expect(notes).toHaveLength(1);
  expect(notes[0]).toContain("#3159 closes #1503, which open #3160 also cites");
  expect(earlyCloses([{ pr: 1, title: "x (#7, layer 2)", closes: [7] }], [])).toEqual(["#1 closes #7 as layer 2 of its stack: is it the last layer of #7's work?"]);
  expect(earlyCloses([{ pr: 1, title: "x (#7)", closes: [7] }], [{ pr: 1, title: "x (#7)" }])).toEqual([]);
});

test("picking puts the refusal registry's rows back in code order, a clean pick or a resolved one (B79)", () => {
  const { work, commit } = fixture();
  const head = "code\tname\n";
  commit("tests/refusals/registry.tsv", `${head}1\ta\n4000\tm\n`, "registry");
  git(run, work, "push", "-q", "origin", "HEAD:main");
  git(run, work, "checkout", "-q", "-b", "layer");
  const parse = commit("tests/refusals/registry.tsv", `${head}1\ta\n4000\tm\n4520\tp\n`, "parse adds 4520");
  git(run, work, "checkout", "-q", "-b", "batch", "origin/main");
  commit("tests/refusals/registry.tsv", `${head}1\ta\n4001\tn\n`, "modules: 4000 goes, 4001 comes");
  commit("tests/refusals/registry.tsv", `${head}1\ta\n4001\tn\n4002\to\n`, "modules adds 4002");
  const r = pickAll(run, work, [parse]);
  expect(r.stoppedAt).toBeNull();
  expect(r.notes).toContain("tests/refusals/registry.tsv: rows put back in order");
  expect(readFileSync(join(work, "tests/refusals/registry.tsv"), "utf8")).toBe(`${head}1\ta\n4001\tn\n4002\to\n4520\tp\n`);
  expect(git(run, work, "status", "--porcelain")).toBe("");
});

test("build-changed: the packages of the changed Rattle and AnTT files, and their crates (#2685)", () => {
  const builds = new Set(["crates/math/nat", "crates/math/nat/laws", "tests/conformance/lexer/check"]);
  expect(changedPackages([
    "crates/math/nat/src/lib.rt", "crates/math/nat/proofs/Mul.antt", "crates/math/nat/README.md",
    "crates/math/nat/laws/src/lib.rt", "tests/conformance/lexer/check/src/main.rt", "tools/x/loose.rt",
  ], d => builds.has(d))).toEqual(["//crates/math/nat", "//crates/math/nat/laws", "//tests/conformance/lexer/check"]);
  expect(changedPackages(["docs/README.md", "tools/typescript/src/a.ts"], () => true)).toEqual([]);
  const query = [
    "_library rule //crates/math/nat/laws:laws",
    "_library rule //crates/math/nat/laws:laws.tests",
    "_dev rule //crates/math/nat/laws:laws.tests.dev",
    "filegroup rule //crates/math/nat/laws:laws_files",
    "_crate_test rule //crates/math/nat/laws:laws_test",
    "_binary rule //crates/math/nat/laws:laws_test_harness",
    "_library rule //crates/math/nat/laws:laws_test_harness.tests",
    "_binary rule //crates/math/nat/laws:laws_test_io_harness",
    "_library rule //crates/math/nat/laws:laws_test_io_harness.tests",
    "_binary rule //crates/math/nat/fuzz:fuzz",
  ].join("\n");
  expect(crateTargets(query)).toEqual(["//crates/math/nat/fuzz:fuzz", "//crates/math/nat/laws:laws", "//crates/math/nat/laws:laws.tests"]);
});

test("a batch's coverage map lands as one commit on its tested head, or not at all when unchanged (#3236)", () => {
  const { work, commit } = fixture();
  const tested = commit("crates/a.rt", "fn a() {}\n", "the batch's last layer");
  const map = join(tempDir("coverage-"), "coverage.json");
  writeFileSync(map, '{"totals":{"agree":1}}\n');
  const r = commitCoverage(run, work, tested, map, "l2b1");
  if ("error" in r) throw new Error(r.error);
  expect(r.changed).toBe(true);
  // One commit on the tested head, changing the map alone.
  expect(git(run, work, "rev-parse", `${r.head}~1`)).toBe(tested);
  expect(git(run, work, "diff", "--name-only", tested, r.head)).toBe(COVERAGE_FILE);
  expect(readFileSync(join(work, COVERAGE_FILE), "utf8")).toBe('{"totals":{"agree":1}}\n');
  // The same map again: nothing to commit, the head lands as it is.
  const again = commitCoverage(run, work, r.head, map, "l2b2");
  expect(again).toEqual({ head: r.head, changed: false });
  // Not on the tested head: refused, nothing written.
  writeFileSync(map, '{"totals":{"agree":2}}\n');
  const off = commitCoverage(run, work, tested, map, "l2b3");
  expect("error" in off && off.error).toContain("not the tested");
  expect(git(run, work, "status", "--porcelain")).toBe("");
});
