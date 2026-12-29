#!/usr/bin/env bun
/**
 * The merge queue: assemble a batch of handed-off PRs, check it cheaply, run its full presubmit, and land
 * it so that `main`'s tree ends equal to the tested head (#1741; FLOW.md's "Merging"). Run from the
 * repository's root, on a local branch that is not `main`.
 *
 *     bun tools/typescript/src/merge_queue.ts range [--record [--lane L]] PR...  # each PR's own commits, PICK lines
 *     bun tools/typescript/src/merge_queue.ts pick SHA...                  # onto HEAD, diff3 blocks resolved
 *     bun tools/typescript/src/merge_queue.ts precheck [--quick] [--build-changed]  # before the full presubmit; stale ports too
 *     bun tools/typescript/src/merge_queue.ts presubmit start REV NAME     # full presubmit, in the background
 *     bun tools/typescript/src/merge_queue.ts presubmit wait NAME          # PASS SHA, or FAIL and why
 *     bun tools/typescript/src/merge_queue.ts coverage NAME                # the pass's coverage map, onto the batch
 *     bun tools/typescript/src/merge_queue.ts land [--as-given] TESTED PR=SHA[,SHA]...  # in tested order; PR=TOP is enough
 *     bun tools/typescript/src/merge_queue.ts unhold PR...                 # out of the batch: the label off
 *
 * - **range** lists a PR's commits from its base (main's merge base, or its base branch) and marks each:
 *   `pick`, `merge` (skipped), `in main` (git cherry), `in a lower PR` (an earlier PR of the range picks a commit of
 *   that subject: a stale copy of a layer below), or `in main? (subject)` (main has a commit of that
 *   subject: a squash title, a squash body's `* subject`, or the ledger of commits this tool landed), or
 *   `in main? (tag)` (a commit of its layer tag, `(#ISSUE, layer L)`, landed in main after it was
 *   written: an older version of a layer that landed by another PR, with another patch or subject). The
 *   last line per PR is `PICK PR SHA…`. `--record` keeps the picks' patch ids for `land`'s check, and their SHAs by author time and subject for
 *   precheck's stale ports, and holds each PR in the
 *   batch (#2330): the `in-batch` label, and a comment naming the lane (`--lane L`, or `$MERGE_LANE`), so
 *   that `push.ts` refuses a force-push to its branch until `land` merges it or `unhold` takes it out.
 * - **pick** cherry-picks the commits; on a conflict it resolves each file's diff3 blocks line by line
 *   (`lib/merge3.ts`: one side's change taken, two edits to one line merged when they don't overlap, rows
 *   both sides added kept) and goes on, or stops with the conflict in place and says which blocks are left.
 *   Set `git config merge.conflictstyle diff3` first: the resolver needs the base.
 * - **precheck**: no uncommitted change; in the files changed against `origin/main`, no conflict marker,
 *   every Python file parses, and no `.rt` or `.ts` file imports one name twice (two layers adding one import merge
 *   into two lines, which Rattle refuses), and no name whose definition the batch removed is still used
 *   (one layer removes it, another adds a use: both merge, neither builds), and every name an added AnTT
 *   `from Rattle.… use` line imports is defined by its module's file (B59: a layer imported a name main
 *   had already removed), and no stale port (#2015: a layer deletes or moves a file that `main` or an earlier
 *   layer changed after its base; a layer edits a file that `main` or an earlier layer deleted or moved; two
 *   layers move or delete one file differently; each layer matched to its PR's commit by `range --record`'s
 *   origins, and a file a batch commit's message names in a line `Repaired: PATH` left out, once the
 *   repair is made), and no refusal code or unsupported program left citing only closed issues by the
 *   issues the batch's PRs close (`closingCitations`: GitHub closes them at the merge, and the next main's
 *   static check fails; R1503 in B78). It notes, without failing, an issue a layer closes before its stack's
 *   work is done (`earlyCloses`: a later open PR cites it, or the layer's title names it; #3159 closed #1503
 *   in B102), and a refusal code that main,
 *   the batch and the open PRs in Handoff name differently (`refusals.ts --check-open`: #2623 and #2669 both
 *   took 1504), for the lane to tell the later PR's owner; then `tools/shell/presubmit.sh --static`, which checks every
 *   generated file against its generator; then `tests/conformance/regenerate.sh` under the reference
 *   Julia, which runs every unsupported program and must leave `tests/conformance` unchanged. `--quick`
 *   stops before the last two. `--build-changed`, after the quick checks, builds the code of the crates
 *   whose `.rt` or `.antt` files the batch changed (`bazel build --output_groups=code`, no proofs; #2685):
 *   pass it after resolving a conflict in a Rattle or AnTT file, so a syntax slip fails in minutes.
 * - **presubmit** refuses a REV that isn't on origin/main (the mutant sample reads the crates changed since
 *   the merge base, so a stale base samples crates the batch never touched), then runs
 *   `tools/shell/presubmit_snapshot.sh REV` to `build/merge_queue/NAME.log`, ending with
 *   a line `PRESUBMIT-EXIT STATUS` of its own (a bare `exit 0` also appears inside the log, and once fooled
 *   a wait loop). `start` prints the lane's (`$MERGE_LANE`) last fresh pass, a run with `PRESUBMIT_FRESH=1`, and
 *   says to run one when there is none in 24 h (#2253); `wait` records a fresh run's pass in `fresh.tsv`. `wait` prints PASS with the mutant sample's `warning:` lines under it (a changed crate the
 *   budget skipped, or a sample that built no mutant; #2366), for the lane to post with the batch.
 * - **coverage** (#3236), after a pass, with the tested batch checked out: commits the pass's coverage map of
 *   Julia's tests (`build/merge_queue/NAME.coverage.json`, which the full presubmit's `julia_tests.ts check
 *   --all` and `coverage` wrote, kept by `presubmit_snapshot.sh` on a pass) to
 *   `docs/design/julia-tests-coverage.json`, in a commit of its own on the top PR, and prints the head to
 *   land, `land HEAD TOP=HEAD`. The commit changes that one generated file, so main's map is always main's
 *   own. With the map unchanged it commits nothing, and the tested head lands as it is.
 * - **land** first fills in each PR's tested commits from the batch (#2427): those whose patch id or origin key
 *   its recording holds, and the fixups that sit on them, so `PR=TOP` is enough; it says what it filled in,
 *   and stops on a given list that differs otherwise (`--as-given` lands the lists as typed). It then checks that each PR's own commits are still those recorded at assembly (patch ids), so
 *   a PR updated after testing is never overwritten with the older tested copy. Then it rebuilds each
 *   PR's branch from its tested commits in a worktree of its own (`MERGE_WORKTREE`, default `../NAME-merge`)
 *   and merges: the bottom layers of a stack on main by `gh stack merge`, any other PR by REST (readied if
 *   a draft, retargeted to main, unstacked if GitHub refuses a stacked PR; re-linked after). It ends with
 *   `MERGE OK` when `origin/main`'s tree equals TESTED, and appends the landed commits' subjects to the
 *   ledger. It takes the `in-batch` label off each PR it merged; its own force-pushes set
 *   `MERGE_QUEUE_PUSH=1`, which the pre-push hook's check (`push.ts --hook`) lets through.
 *   A batch that changes `tools/reference_julia` also starts `inventory_refresh.ts` in the background
 *   once it has landed, to measure the inventory's export again and open it as a PR (#3292).
 * - **unhold** takes the `in-batch` label off PRs that leave a batch unmerged (a bounce, a split).
 *   Another author's branch (outside `crutcher/a469d9/`) is never rewritten: its PR lands alone, as it
 *   stands, its batch fixups pushed onto its head as a fast-forward, the squash pinned to that head, and
 *   main's tree checked against its last tested commit. Put such PRs last in the batch.
 *
 * State lives in `build/merge_queue/` (git-ignored): the ledger, the recorded picks, the presubmit logs.
 */
import { existsSync, mkdirSync, openSync, readdirSync, readFileSync, realpathSync, appendFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { closingCitations, earlyCloses, messageCloses, commitCoverage, definedTwice, type Finding, rangeArgs, ensureBatchLabel, ghHub, git, hold, knownSubjects, knownTags, land, ownCommits, patchId, pickAll, quickChecks, liftedWarnings, removedButUsed, stalePorts, commitKey, fillPlan, freshNote, importedButUndefined, deletedButImported, strayFiles, spawnRunner, changedPackages, changesReference, crateTargets } from "../lib/merge_queue.ts";
import { ROOT, referenceJulia } from "../lib/toolkit.ts";
import { codeClashes, openHeld, parseRegistry, REGISTRY } from "./refusals.ts";
import { DIR as UNSUPPORTED_DIR, programs, states as issueStates } from "./unsupported.ts";

const REPO = "crutcher/verne";
const STATE = join(ROOT, "build", "merge_queue");
const LEDGER = join(STATE, "landed_subjects.txt");
const FRESH = join(STATE, "fresh.tsv");  // each passing fresh presubmit: time, lane, name, commit (#2253)
const run = spawnRunner;
const out = (s: string) => console.log(s);

function picksFor(pr: number, known: Set<string>, tags: Map<string, number>, hub = ghHub(run, ROOT, REPO), verbose = false, lower: Set<string> = new Set()): string[] {
  const info = hub.pr(pr);
  const cs = ownCommits(run, ROOT, info, known, lower, tags);
  for (const c of cs) if (c.verdict === "pick") lower.add(c.subject);
  if (verbose) {
    out(`== #${pr} base=${info.base} head=${info.head} draft=${info.draft}`);
    for (const c of cs) out(`   ${c.verdict.padEnd(18)} ${c.sha.slice(0, 8)} ${c.subject}`);
  }
  return cs.filter(c => c.verdict === "pick").map(c => c.sha.slice(0, 10));
}

/** Every recorded pick's SHA by its `commitKey`, from `range --record`'s files (a later record of one key wins). */
function recordedOrigins(): Map<string, string> {
  const m = new Map<string, string>();
  const dir = join(STATE, "origins");
  if (!existsSync(dir)) return m;
  for (const f of readdirSync(dir)) {
    for (const line of readFileSync(join(dir, f), "utf8").split("\n")) {
      const at = line.lastIndexOf("\t");
      if (at > 0) m.set(line.slice(0, at), line.slice(at + 1));
    }
  }
  return m;
}

/** The batch's PRs: those whose recorded picks (`range --record`) are among the commits on HEAD past `base`. */
function batchPrs(base: string): number[] {
  const dir = join(STATE, "origins");
  if (!existsSync(dir)) return [];
  const keys = new Set(git(run, ROOT, "rev-list", "--no-merges", `${base}..HEAD`).split("\n").filter(Boolean).map(c => commitKey(run, ROOT, c)));
  const prs: number[] = [];
  for (const f of readdirSync(dir)) {
    if (!/^\d+$/.test(f)) continue;
    const lines = readFileSync(join(dir, f), "utf8").split("\n");
    if (lines.some(l => l.lastIndexOf("\t") > 0 && keys.has(l.slice(0, l.lastIndexOf("\t"))))) prs.push(Number(f));
  }
  return prs.sort((a, b) => a - b);
}

/**
 * The issues each PR closes when it merges: GitHub's closing references, and the `Closes #N` (`Fixes`,
 * `Resolves`) lines of its body, since GitHub links them only for a PR on the default branch, not for a
 * layer stacked on another. Null when GitHub can't be asked.
 */
function closedBy(prs: number[], titles?: Map<number, string>): Map<number, number[]> | null {
  const m = new Map<number, number[]>();
  for (const pr of prs) {
    const r = run(["gh", "pr", "view", String(pr), "-R", REPO, "--json", "title,body,closingIssuesReferences"], ROOT);
    if (r.status !== 0) return null;
    const j = JSON.parse(r.stdout) as { title: string; body: string; closingIssuesReferences: { number: number }[] };
    const ns = new Set([...j.closingIssuesReferences.map(x => x.number), ...messageCloses(j.body ?? "")]);
    m.set(pr, [...ns].sort((a, b) => a - b));
    titles?.set(pr, j.title);
  }
  return m;
}

/**
 * The issues the batch's commit messages close (`messageCloses`), by PR: a commit's PR is the one its
 * recorded pick (`range --record`'s origins) names, and a fixup, which none names, is the PR's below it.
 * GitHub closes them when the squash reaches main, as it does a PR body's: B104's own #3328 said "closed
 * #1503" in its message, which precheck read only from the PR body. PR 0: a commit below every matched pick.
 */
function commitCloses(base: string): Map<number, number[]> {
  const dir = join(STATE, "origins");
  const byKey = new Map<string, number>();
  if (existsSync(dir)) for (const f of readdirSync(dir)) {
    if (!/^\d+$/.test(f)) continue;
    for (const l of readFileSync(join(dir, f), "utf8").split("\n")) { const at = l.lastIndexOf("\t"); if (at > 0) byKey.set(l.slice(0, at), Number(f)); }
  }
  const m = new Map<number, number[]>();
  let pr = 0;
  for (const c of git(run, ROOT, "rev-list", "--reverse", "--no-merges", `${base}..HEAD`).split("\n").filter(Boolean)) {
    pr = byKey.get(commitKey(run, ROOT, c)) ?? pr;
    const ns = messageCloses(git(run, ROOT, "log", "-1", "--format=%B", c));
    if (ns.length > 0) m.set(pr, [...new Set([...(m.get(pr) ?? []), ...ns])].sort((a, b) => a - b));
  }
  return m;
}

/** The open PRs' numbers and titles, for `earlyCloses`; null if GitHub can't be asked. */
function openTitles(): { pr: number; title: string }[] | null {
  const r = run(["gh", "pr", "list", "-R", REPO, "--state", "open", "--limit", "500", "--json", "number,title"], ROOT);
  if (r.status !== 0) return null;
  return (JSON.parse(r.stdout) as { number: number; title: string }[]).map(p => ({ pr: p.number, title: p.title }));
}

/** What the batch's landing would leave citing only closed issues (`closingCitations`), on HEAD's tree. */
function closingFindings(base: string): Finding[] {
  const titles = new Map<number, string>();
  const closes = closedBy(batchPrs(base), titles);
  if (closes === null) { out("  (citations the batch closes: unchecked, since GitHub can't be asked)"); return []; }
  for (const [pr, ns] of commitCloses(base)) closes.set(pr, [...new Set([...(closes.get(pr) ?? []), ...ns])].sort((a, b) => a - b));
  // An issue a layer closes before its stack's work is done (#3159 closed #1503 in B102): noted, for the lane to ask.
  const open = openTitles();
  if (open === null) out("  note: issues closed early unchecked, since GitHub can't list the open PRs");
  const batch = [...closes].map(([pr, ns]) => ({ pr, title: titles.get(pr) ?? "", closes: ns }));
  for (const n of earlyCloses(batch, (open ?? []).filter(o => !closes.has(o.pr)))) out(`  note: closed early? ${n}`);
  const cites: [string, number[]][] = [
    ...parseRegistry(readFileSync(join(ROOT, REGISTRY), "utf8")).codes.map(c => [`${REGISTRY}: R${c.code} (${c.name})`, c.issues] as [string, number[]]),
    ...[...programs()].map(([f, ns]) => [`${UNSUPPORTED_DIR}/${f}`, ns ?? []] as [string, number[]]),
  ];
  const closing = new Set([...closes.values()].flat());
  const others = [...new Set(cites.flatMap(([, ns]) => ns))].filter(n => !closing.has(n));
  return closingCitations(closes, cites, issueStates(others));
}

/**
 * `precheck --build-changed` (#2685): build only the crates whose `.rt` or `.antt` files the batch changed,
 * their code without proofs (`--output_groups=code`), so a syntax or type slip from a conflict resolution
 * fails in minutes, not after the full presubmit's build (B79's stray `;`). Rattle has no parse-only mode.
 * It takes one of the Bazel gate's slots. The error, or null when every crate builds.
 */
function buildChanged(files: string[]): string | null {
  const pkgs = changedPackages(files, d => existsSync(join(ROOT, d, "BUILD.bazel")) || existsSync(join(ROOT, d, "BUILD")));
  if (pkgs.length === 0) { out("  build-changed: no .rt or .antt file changed"); return null; }
  const q = run(["bazel", "query", "--output=label_kind", pkgs.map(p => `${p}:all`).join(" + ")], ROOT);
  if (q.status !== 0) return `build-changed: bazel query failed: ${q.stderr.trim().split("\n").slice(-3).join(" ")}`;
  const targets = crateTargets(q.stdout);
  out(`  build-changed: ${targets.length} crates in ${pkgs.join(" ")}`);
  const log = join(STATE, `build_changed_${git(run, ROOT, "rev-parse", "--short", "HEAD")}.log`);
  const started = Date.now();
  const b = run(["bazel", "build", "--color=no", "--output_groups=code", ...targets], ROOT);
  writeFileSync(log, b.stdout + b.stderr);
  out(`  build-changed: ${b.status === 0 ? "built" : "failed"} in ${Math.round((Date.now() - started) / 1000)} s (log ${log})`);
  if (b.status === 0) return null;
  // Each error with the `--> FILE:LINE:COL` under it, once: a crate and its NAME.tests report one slip twice.
  const lines = (b.stdout + b.stderr).split("\n");
  const errors = new Set<string>();
  lines.forEach((l, i) => {
    if (!/^(ERROR|error)\b/.test(l)) return;
    const at = lines[i + 1]?.trim().startsWith("-->") ? ` ${lines[i + 1]!.trim()}` : "";
    errors.add(`${l}${at}`.slice(0, 200));
  });
  for (const e of [...errors].slice(0, 8)) out(`    ${e}`);
  return `build-changed: a changed crate doesn't build (log ${log})`;
}

/** Put juliaup's reference Julia first on PATH, as presubmit needs (`julia` may be another version). */
function withJulia(): NodeJS.ProcessEnv {
  const dir = join(homedir(), ".julia", "juliaup");
  const ref = referenceJulia();
  const hit = existsSync(dir) ? readdirSync(dir).find(d => d.startsWith(`julia-${ref}`)) : undefined;
  return hit ? { ...process.env, PATH: `${join(dir, hit, "bin")}:${process.env.PATH}` } : process.env;
}

/**
 * The checkout the shell is in, when it isn't this tool's own: every command acts on `ROOT`, the
 * checkout the script lives in, so running the main checkout's copy from a merge worktree picked a
 * whole batch onto the main checkout's branch (B58).
 */
export function otherCheckout(cwd: string, root: string): string | null {
  const top = spawnSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8" }).stdout.trim();
  const real = (p: string) => { try { return realpathSync(p); } catch { return p; } };
  return top !== "" && real(top) !== real(root) ? top : null;
}

function main(argv: string[]): number {
  const [cmd, ...args] = argv;
  const other = otherCheckout(process.cwd(), ROOT);
  if (other !== null) {
    console.error(`merge_queue.ts acts on its own checkout, ${ROOT}, but the shell is in ${other}: run that checkout's copy, bun tools/typescript/src/merge_queue.ts, from its root`);
    return 2;
  }
  mkdirSync(STATE, { recursive: true });
  git(run, ROOT, "fetch", "-q", "origin");
  if (cmd === "range") {
    const { record, lane, prs } = rangeArgs(args, process.env.MERGE_LANE);
    const known = knownSubjects(run, ROOT, LEDGER), tags = knownTags(run, ROOT);
    if (record) ensureBatchLabel(run, ROOT, REPO);
    let failed = false;
    const lower = new Set<string>();  // the subjects of the picks so far: a later PR's copy of one isn't its own
    for (const pr of prs) {
      const picks = picksFor(pr, known, tags, undefined, true, lower);
      out(`PICK ${pr} ${picks.join(" ")}`);
      if (record) {
        mkdirSync(join(STATE, "picks"), { recursive: true });
        writeFileSync(join(STATE, "picks", String(pr)), picks.map(c => patchId(run, ROOT, c)).join("\n") + "\n");
        // Each pick's SHA by its author time and subject, for precheck's stale ports (#2015).
        mkdirSync(join(STATE, "origins"), { recursive: true });
        writeFileSync(join(STATE, "origins", String(pr)), picks.map(c => `${commitKey(run, ROOT, c)}\t${git(run, ROOT, "rev-parse", c)}`).join("\n") + "\n");
        const err = hold(run, ROOT, REPO, pr, true, lane);
        if (err !== null) { out(`  not held: ${err}`); failed = true; }
      }
    }
    return failed ? 1 : 0;
  }
  if (cmd === "coverage" && args.length === 1) {
    const name = args[0]!, shaFile = join(STATE, `${name}.sha`), map = join(STATE, `${name}.coverage.json`);
    if (!existsSync(shaFile)) { out(`no presubmit named ${name} (${shaFile})`); return 1; }
    if (!existsSync(map)) { out(`no coverage map for ${name} (${map}): a pass of the full presubmit writes it`); return 1; }
    const r = commitCoverage(run, ROOT, readFileSync(shaFile, "utf8").trim(), map, name);
    if ("error" in r) { out(`COVERAGE STOP: ${r.error}`); return 1; }
    out(r.changed ? `COVERAGE ${r.head}: land ${r.head.slice(0, 10)} TOP=${r.head.slice(0, 10)} (TOP: the batch's last PR)` : `COVERAGE unchanged: land the tested head as it is`);
    return 0;
  }
  if (cmd === "unhold" && args.length > 0) {
    const errs = args.map(Number).map(pr => hold(run, ROOT, REPO, pr, false)).filter((e): e is string => e !== null);
    for (const e of errs) out(`  ${e}`);
    out(errs.length === 0 ? `UNHELD ${args.join(" ")}` : "UNHOLD FAIL");
    return errs.length === 0 ? 0 : 1;
  }
  if (cmd === "pick") {
    if (git(run, ROOT, "config", "merge.conflictstyle") !== "diff3") { out("set `git config merge.conflictstyle diff3` first"); return 1; }
    const r = pickAll(run, ROOT, args);
    for (const n of r.notes) out(`  ${n}`);
    for (const p of r.picked) out(`picked ${git(run, ROOT, "log", "-1", "--format=%h %s", p).slice(0, 100)}`);
    if (r.stoppedAt !== null) { out(`STOPPED at ${r.stoppedAt}: resolve by hand, git add, cherry-pick --continue, then pick the rest`); return 2; }
    return 0;
  }
  if (cmd === "precheck") {
    if (git(run, ROOT, "status", "--porcelain", "--untracked-files=no") !== "") { out("PRECHECK FAIL: uncommitted changes"); return 1; }
    const files = git(run, ROOT, "diff", "--name-only", "origin/main", "HEAD").split("\n").filter(Boolean);
    const found = [
      ...quickChecks(run, ROOT, files, f => (existsSync(join(ROOT, f)) ? readFileSync(join(ROOT, f), "utf8") : null)),
      ...removedButUsed(run, ROOT, "origin/main"),
      ...definedTwice(run, ROOT, "origin/main"),
      ...importedButUndefined(run, ROOT, "origin/main"),
      ...deletedButImported(run, ROOT, "origin/main"),
      ...strayFiles(run, ROOT, "origin/main"),
      ...stalePorts(run, ROOT, "origin/main", recordedOrigins()),
      ...closingFindings("origin/main"),
    ];
    for (const f of found) out(`  ${f.check}: ${f.detail}`);
    // A code two open PRs both took (`refusals.ts --check-open`) is noted, not failed: the PR that must
    // take another code is the one outside the batch, or the later of two outside it.
    const held = openHeld([]);
    if (held === null) out("  note: the refusal codes of the open PRs unchecked, since GitHub can't be asked");
    for (const c of held === null ? [] : codeClashes(held)) out(`  note: a refusal code named twice (tell the later PR's owner to renumber): ${c}`);
    if (found.length > 0) { out("PRECHECK FAIL: quick checks"); return 1; }
    if (args.includes("--build-changed")) {
      const failed = buildChanged(files);
      if (failed !== null) { out(`PRECHECK FAIL: ${failed}`); return 1; }
    }
    if (args.includes("--quick")) { out("PRECHECK OK (quick)"); return 0; }
    const env = withJulia();
    // One log per head: both lanes share build/merge_queue/ through a link, and one name interleaved their runs.
    const log = join(STATE, `precheck_${git(run, ROOT, "rev-parse", "--short", "HEAD")}.log`);
    for (const [name, c] of [["presubmit --static", ["tools/shell/presubmit.sh", "--static"]], ["regenerate.sh", ["tests/conformance/regenerate.sh"]]] as const) {
      const r = spawnSync(c[0], c.slice(1), { cwd: ROOT, env, encoding: "utf8", maxBuffer: 1 << 30 });
      appendFileSync(log, `== ${name}\n${r.stdout}${r.stderr}`);
      if (r.status !== 0) { out(`PRECHECK FAIL: ${name} (log ${log})`); return 1; }
    }
    const changed = git(run, ROOT, "status", "--porcelain", "tests/conformance");
    if (changed !== "") { out(`PRECHECK FAIL: regenerate.sh changed tests/conformance:\n${changed}`); return 1; }
    out(`PRECHECK OK ${git(run, ROOT, "rev-parse", "--short", "HEAD")}`);
    return 0;
  }
  if (cmd === "presubmit") {
    const [sub, a, b] = args;
    if (sub === "start" && a && b) {
      const sha = git(run, ROOT, "rev-parse", a);
      // On today's main, not on the main a landing just replaced with squashes of the same tree: the mutant
      // sample takes the crates changed since the merge base with origin/main, and a stale base adds every
      // crate the last landing touched (B33 and B36 each lost a run to an equivalent bigint mutant so).
      run(["git", "fetch", "-q", "origin", "main"], ROOT);
      if (run(["git", "merge-base", "--is-ancestor", "origin/main", sha], ROOT).status !== 0) {
        out(`${a} isn't on origin/main: rebase the batch onto it first (git rebase --onto origin/main OLD_BASE ${a}),`);
        out("so that the mutant sample reads only this batch's crates"); return 1;
      }
      // One snapshot presubmit at a time (its flock): say so now, not in a log that ends at once with a
      // status a later `wait` reads as this batch's failure.
      if (spawnSync("flock", ["-n", join(ROOT, "build", "presubmit_snapshot.lock"), "true"]).status !== 0) {
        out("another snapshot presubmit is running: start this one after it ends"); return 1;
      }
      writeFileSync(join(STATE, `${b}.sha`), sha + "\n");
      // One fresh run per merge lane per day (#2253): this run's freshness and lane, for `wait` to record its pass.
      const lane = process.env.MERGE_LANE ?? "unnamed", fresh = process.env.PRESUBMIT_FRESH === "1";
      const freshFile = join(STATE, `${b}.fresh`);
      if (fresh) writeFileSync(freshFile, lane + "\n");
      else if (existsSync(freshFile)) rmSync(freshFile);
      out(freshNote(existsSync(FRESH) ? readFileSync(FRESH, "utf8") : "", lane, new Date(), fresh));
      const log = join(STATE, `${b}.log`);
      // On a pass, the tree's coverage map (#3236) is kept beside the log, for `coverage NAME`.
      const map = join(STATE, `${b}.coverage.json`);
      if (existsSync(map)) rmSync(map);
      const child = spawn("bash", ["-c", `tools/shell/presubmit_snapshot.sh ${sha} > '${log}' 2>&1; s=$?; if [ $s -eq 0 ] && [ -f build/presubmit.coverage.json ]; then cp build/presubmit.coverage.json '${map}'; fi; printf '\\nPRESUBMIT-EXIT %s\\n' $s >> '${log}'`],
        { cwd: ROOT, env: withJulia(), detached: true, stdio: "ignore" });
      child.unref();
      out(`started ${b} on ${sha} (log ${log})`);
      return 0;
    }
    if (sub === "wait" && a) {
      const log = join(STATE, `${a}.log`), sha = readFileSync(join(STATE, `${a}.sha`), "utf8").trim();
      for (;;) {
        const text = existsSync(log) ? readFileSync(log, "utf8") : "";
        // Bazel's last colour code has no newline after it, so a failed run's line reads
        // `\x1b[0mPRESUBMIT-EXIT 1`: strip colour codes, or a failure is never seen and wait never ends (B50).
        const last = (text.trimEnd().split("\n").pop() ?? "").replace(/\x1b\[[0-9;]*m/g, "");
        if (last.startsWith("PRESUBMIT-EXIT ")) {
          if (last === "PRESUBMIT-EXIT 0" && text.includes(`Presubmit passed for ${sha}`)) {
            out(`PASS ${sha}`);
            const freshFile = join(STATE, `${a}.fresh`);
            if (existsSync(freshFile)) {
              const lane = readFileSync(freshFile, "utf8").trim();
              appendFileSync(FRESH, `${new Date().toISOString()}\t${lane}\t${a}\t${sha}\n`);
              rmSync(freshFile);
              out(`  a fresh pass (PRESUBMIT_FRESH=1), recorded for lane ${lane}: say so in the batch's #39 post`);
            }
            for (const w of liftedWarnings(text)) out(`  ${w}`);
            if (existsSync(join(STATE, `${a}.coverage.json`))) out(`  its coverage map: \`merge_queue.ts coverage ${a}\` commits it onto the batch before \`land\``);
            return 0;
          }
          out(`FAIL ${a} (${sha})`);
          for (const l of text.split("\n")) if (/did NOT|FAILED|^error|: error|FAIL:|differs$/.test(l)) out(`  ${l.slice(0, 200)}`);
          return 1;
        }
        Bun.sleepSync(20_000);
      }
    }
  }
  if (cmd === "land" && args.filter(a => a !== "--as-given").length >= 2) {
    const asGiven = args.includes("--as-given");
    const [tested, ...rest] = args.filter(a => a !== "--as-given");
    let plan = rest.map(a => { const [n, s] = a.split("="); return [Number(n), s!.split(",")] as [number, string[]]; });
    if (!asGiven) {
      // Each PR's commits filled in from the batch: its recorded picks and the fixups on them (#2427).
      const keysOf = (pr: number) => {
        const f = join(STATE, "origins", String(pr));
        return existsSync(f) ? new Set(readFileSync(f, "utf8").split("\n").filter(Boolean).map(l => l.slice(0, l.lastIndexOf("\t")))) : null;
      };
      const recorded = (pr: number) => { const f = join(STATE, "picks", String(pr)); return existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean) : null; };
      const filled = fillPlan(run, ROOT, "origin/main", git(run, ROOT, "rev-parse", tested!), plan, recorded, keysOf);
      for (const n of filled.notes) out(`  ${n}`);
      if (filled.error !== null) { out(`LAND STOP: ${filled.error}`); return 1; }
      plan = filled.plan;
    }
    const worktree = process.env.MERGE_WORKTREE ?? join(dirname(ROOT), `${basename(ROOT)}-merge`);
    if (!existsSync(worktree)) git(run, ROOT, "worktree", "add", "-q", "--detach", worktree, "origin/main");
    if (git(run, worktree, "status", "--porcelain", "--untracked-files=no") !== "") {
      run(["git", "cherry-pick", "--abort"], worktree);
      git(run, worktree, "reset", "-q", "--hard");
    }
    const hub = ghHub(run, ROOT, REPO);
    const known = knownSubjects(run, ROOT, LEDGER), tags = knownTags(run, ROOT);
    process.env.MERGE_QUEUE_PUSH = "1";  // its rebuilds force-push held branches, by design
    // A batch that changes the reference Julia leaves the inventory's export behind (#3292): noted now,
    // while origin/main is the batch's base, and acted on once it has landed.
    const newReference = changesReference(run, ROOT, "origin/main", tested!);
    const ok = land({
      run, worktree, hub, log: out, sleep: ms => Bun.sleepSync(ms),
      recorded: pr => { const f = join(STATE, "picks", String(pr)); return existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean) : null; },
      currentPicks: pr => picksFor(pr, known, tags, hub),
    }, git(run, ROOT, "rev-parse", tested!), plan);
    if (ok) for (const [, shas] of plan) for (const c of shas) appendFileSync(LEDGER, git(run, ROOT, "log", "-1", "--format=%s", c) + "\n");
    if (ok && newReference) {
      const log = join(ROOT, "build/inventory-refresh.out");
      mkdirSync(dirname(log), { recursive: true });
      const fd = openSync(log, "a");
      spawn("bun", [join(ROOT, "tools/typescript/src/inventory_refresh.ts")], { cwd: ROOT, detached: true, stdio: ["ignore", fd, fd] }).unref();
      out(`the reference Julia changed: the inventory's export is measured again in the background, and opened as a PR (#3292; log ${log})`);
    }
    // Each merged PR's hold ends; one left open stays held until the lane says otherwise (`unhold`).
    for (const [n] of plan) if (hub.pr(n).merged) { const e = hold(run, ROOT, REPO, n, false); if (e !== null) out(`  ${e}`); }
    return ok ? 0 : 1;
  }
  out(readFileSync(import.meta.path, "utf8").split("\n").slice(2, 14).join("\n"));
  return 2;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
