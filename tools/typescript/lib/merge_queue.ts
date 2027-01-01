/**
 * The merge queue's logic (#1741; the merge coordinator's scratchpad scripts `prrange.sh`, `pick_all.sh`,
 * `precheck.sh` and `merge_batch.py`, ported): which commits are a PR's own, picking them onto a batch with
 * diff3 blocks resolved (`merge3.ts`), the cheap checks before a batch's full presubmit, and landing a
 * tested batch so that `main`'s tree ends equal to the tested head. `src/merge_queue.ts` is the command
 * line; FLOW.md's "Merging" section says when each step runs.
 *
 * Git and GitHub are reached through `Runner`, so that the tests drive it on fixture repositories with
 * a fake GitHub.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { hasMarkers, resolveText } from "./merge3.ts";
import { ORDERED, ordered } from "../src/rowmerge.ts";

/** Runs a command in a directory: its status and output. */
export type Runner = (cmd: string[], cwd: string, input?: string) => { status: number; stdout: string; stderr: string };

export const spawnRunner: Runner = (cmd, cwd, input) => {
  const r = spawnSync(cmd[0]!, cmd.slice(1), { cwd, encoding: "utf8", input, maxBuffer: 1 << 30 });
  return { status: r.status ?? 1, stdout: r.stdout ?? "", stderr: (r.stderr ?? "") + (r.error ? String(r.error) : "") };
};

/**
 * A fetch that lost a race for a ref with another fetch in a shared repository (every worktree and
 * agent shares one `.git`): B58's land stopped halfway on "fetching ref refs/remotes/origin/main
 * failed: incorrect old value provided" while another lane fetched.
 */
export const FETCH_RACE = /incorrect old value provided|cannot lock ref|unable to update local ref/;

/** A git command's output, or a thrown error naming it. A fetch that lost a ref race is tried again, up to 5 times. */
export function git(run: Runner, cwd: string, ...args: string[]): string {
  let r = run(["git", ...args], cwd);
  for (let i = 1; r.status !== 0 && args[0] === "fetch" && FETCH_RACE.test(r.stderr) && i < 5; i++) {
    Bun.sleepSync(500 * i);
    r = run(["git", ...args], cwd);
  }
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr.trim()}`);
  return r.stdout.trim();
}

/** What a PR is, as the queue needs it. */
export interface PrInfo {
  number: number; base: string; head: string; draft: boolean; state: string; merged: boolean; title: string;
  /** GitHub's verdict on merging it into its base: null while GitHub is still computing it. */
  mergeable?: boolean | null;
}

/** A linked GitHub stack: its number, base and PRs bottom first. */
export interface Stack { number: number; base: string; prs: { number: number; state: string }[] }

/** GitHub, as the queue uses it; `ghHub` is the real one, through `gh api`. */
export interface Hub {
  pr(n: number): PrInfo;
  stacks(): Stack[];
  retarget(n: number, base: string): { ok: boolean; message: string };
  ready(n: number): void;
  /** Squash-merge; with `sha`, only if the PR's head is still that commit. */
  squash(n: number, title: string, sha?: string): { ok: boolean; message: string };
  stackMerge(top: number): string;
  unstack(stack: number): void;
  link(prs: number[]): void;
}

export function ghHub(run: Runner, cwd: string, repo: string): Hub {
  const api = (...args: string[]) => run(["gh", "api", ...args], cwd);
  const json = (...args: string[]) => {
    const r = api(...args);
    if (r.status !== 0) throw new Error(`gh api ${args.join(" ")}: ${r.stderr.trim() || r.stdout.trim()}`);
    return JSON.parse(r.stdout);
  };
  return {
    pr(n) {
      const p = json(`repos/${repo}/pulls/${n}`);
      return { number: n, base: p.base.ref, head: p.head.ref, draft: p.draft, state: p.state, merged: p.merged_at !== null, title: p.title, mergeable: p.mergeable };
    },
    // Every page: the first holds only 30 of the repository's 116 stacks, and B41's #1723, in stack
    // #1724, wasn't among them, so its REST merge was refused as stacked six times with nothing to unstack.
    stacks() {
      const r = api("--paginate", `repos/${repo}/stacks?per_page=100`, "--jq",
        ".[] | select(.open) | {number, base: .base.ref, prs: [.pull_requests[] | {number, state}]}");
      if (r.status !== 0) throw new Error(`gh api stacks: ${r.stderr.trim()}`);
      return r.stdout.split("\n").filter(Boolean).map(l => JSON.parse(l) as Stack);
    },
    retarget(n, base) {
      const r = api("-X", "PATCH", `repos/${repo}/pulls/${n}`, "-f", `base=${base}`);
      return { ok: r.status === 0, message: (r.stderr + r.stdout).trim() };
    },
    // GraphQL only (REST has no draft-to-ready): a failure, such as the shared rate limit, stops the run
    ready(n) { const r = run(["gh", "pr", "ready", String(n)], cwd); if (r.status !== 0) throw new Error(`gh pr ready ${n}: ${r.stderr.trim()}`); },
    squash(n, title, sha) {
      const r = api("-X", "PUT", `repos/${repo}/pulls/${n}/merge`, "-f", "merge_method=squash", "-f", `commit_title=${title}`,
        ...(sha ? ["-f", `sha=${sha}`] : []), "--jq", ".message");
      return { ok: r.status === 0, message: (r.stdout + r.stderr).trim() };
    },
    stackMerge(top) {
      const r = run(["gh", "stack", "merge", String(top), "--squash", "--yes"], cwd);
      return (r.stdout + r.stderr).trim();
    },
    unstack(stack) { run(["gh", "stack", "unstack", String(stack)], cwd); },
    link(prs) { run(["gh", "stack", "link", ...prs.map(String)], cwd); },
  };
}

// ---- A PR's own commits

/**
 * A subject's layer tag, `(#ISSUE, layer L)` as `tag:#ISSUE layer L`, or null when it has none (B99):
 * the key a layer keeps when a rebase or a port changes its subject's other words or its patch.
 */
export function layerTag(subject: string): string | null {
  const m = /\(#(\d+),? layer ([^)\s,]+)\)/.exec(subject);
  return m === null ? null : `tag:#${m[1]} layer ${m[2]}`;
}

/**
 * Main's layer tags (`layerTag`), from its squash titles and their bodies' `* subject` lines, each with
 * the last time (commit time, seconds) a commit of that tag landed. A tag isn't unique: a later stack
 * for the same issue may number its layers from 1 again (#1236's and #2479's layer 1 each landed
 * twice), so a tag marks a commit as landed only if it was written before the landing.
 */
export function knownTags(run: Runner, cwd: string): Map<string, number> {
  const m = new Map<string, number>();
  const log = git(run, cwd, "log", "--format=%x00%ct%x01%s%n%b", "-3000", "origin/main");
  for (const entry of log.split("\0")) {
    if (!entry) continue;
    const [time, text] = entry.split("\x01");
    const t = Number(time);
    for (const line of (text ?? "").split("\n")) {
      const tag = layerTag(line.startsWith("* ") ? line.slice(2) : line);
      if (tag !== null && !((m.get(tag) ?? -1) >= t)) m.set(tag, t);
    }
  }
  return m;
}

/** The subjects that mark a commit as already in main: main's squash titles with and without their
 * trailing ` (#PR)`, the `* subject` lines a squash body lists, and the queue's ledger of landed commits
 * (a PR's title may differ from its commit's subject). */
export function knownSubjects(run: Runner, cwd: string, ledger: string | null): Set<string> {
  const titles = git(run, cwd, "log", "--format=%s", "-3000", "origin/main").split("\n");
  const bodies = git(run, cwd, "log", "--format=%b", "-3000", "origin/main").split("\n");
  const s = new Set<string>();
  for (const t of titles) { s.add(t); s.add(t.replace(/ \(#\d+\)$/, "")); }
  for (const l of bodies) if (l.startsWith("* ")) s.add(l.slice(2));
  if (ledger !== null) { try { for (const l of readFileSync(ledger, "utf8").split("\n")) if (l) s.add(l); } catch { /* none yet */ } }
  return s;
}

export interface OwnCommit { sha: string; subject: string; verdict: "pick" | "merge" | "in main" | "in main? (subject)" | "in main? (tag)" | "in a lower PR" }

/**
 * A PR's commits from its base to its head, each with whether to pick it: merge commits never; a commit
 * whose patch main already has (`git cherry`), or whose subject marks it as landed, is skipped. The base
 * is the merge base with main for a PR on main, else its base branch. A commit with the subject of one
 * that `lower` holds, a lower layer's pick in the same batch, is that layer's: a branch that still carries
 * the old copy of a layer its owner rebased below it (L2-B31: #2679 held #2672's layer 16 as it was
 * before #2672's rebase) would otherwise pick it twice, and `land` would then stop on it. A commit whose
 * layer tag (`layerTag`) landed in main after the commit was written (`tags`, `knownTags`) is
 * `in main? (tag)`: a branch that still carries an older version of a layer that landed through another
 * PR (B99: #3213 held #2992's layer 1 as it was before #3175 landed it, with another patch and subject)
 * would otherwise pick it as a change.
 */
export function ownCommits(run: Runner, cwd: string, info: Pick<PrInfo, "base" | "head">, known: Set<string>, lower: Set<string> = new Set(), tags: Map<string, number> = new Map()): OwnCommit[] {
  const head = git(run, cwd, "rev-parse", `origin/${info.head}`);
  const base = info.base === "main" ? git(run, cwd, "merge-base", "origin/main", head) : git(run, cwd, "rev-parse", `origin/${info.base}`);
  const shas = git(run, cwd, "rev-list", "--reverse", `${base}..${head}`).split("\n").filter(Boolean);
  return shas.map(sha => {
    const subject = git(run, cwd, "log", "-1", "--format=%s", sha);
    const parents = git(run, cwd, "rev-list", "--parents", "-n1", sha).split(" ").length - 1;
    if (parents > 1) return { sha, subject, verdict: "merge" as const };
    if (git(run, cwd, "cherry", "origin/main", sha, `${sha}~1`).startsWith("-")) return { sha, subject, verdict: "in main" as const };
    if (known.has(subject)) return { sha, subject, verdict: "in main? (subject)" as const };
    const tag = layerTag(subject);
    const landed = tag === null ? undefined : tags.get(tag);
    if (landed !== undefined && Number(git(run, cwd, "log", "-1", "--format=%at", sha)) <= landed) return { sha, subject, verdict: "in main? (tag)" as const };
    if (lower.has(subject)) return { sha, subject, verdict: "in a lower PR" as const };
    return { sha, subject, verdict: "pick" as const };
  });
}

/** A commit's patch id (`git patch-id --stable`), which a rebase that changes nothing keeps. */
export function patchId(run: Runner, cwd: string, sha: string): string {
  const show = run(["git", "show", sha], cwd).stdout;
  return run(["git", "patch-id", "--stable"], cwd, show).stdout.split(" ")[0] ?? "";
}

// ---- Picking

/**
 * After a pick, the row files that must stay in key order (`rowmerge.ts`'s `ORDERED`) put back in it,
 * amending the pick: git places a row where its side had it, so a clean pick can leave two layers'
 * codes out of order as well as a resolved one (B79).
 */
function reorderRows(run: Runner, cwd: string): string[] {
  const notes: string[] = [];
  const touched = git(run, cwd, "diff", "--name-only", "HEAD~1", "HEAD").split("\n").filter(f => f in ORDERED);
  for (const f of touched) {
    const path = join(cwd, f);
    const text = readFileSync(path, "utf8"), want = ordered(f, text);
    if (want === text) continue;
    writeFileSync(path, want);
    git(run, cwd, "add", f);
    notes.push(`${f}: rows put back in order`);
  }
  if (notes.length > 0) git(run, cwd, "-c", "core.editor=true", "commit", "-q", "--amend", "--no-edit");
  return notes;
}

export interface PickResult { picked: string[]; stoppedAt: string | null; notes: string[] }

/**
 * Cherry-pick each commit onto the checkout in `cwd`. On a conflict, each conflicted file's diff3 blocks
 * are resolved (`resolveText`); the pick continues only if every block resolved, no marker is left and a
 * Python file still parses. A delete/modify or add/add conflict always stops it. Otherwise it stops there, the conflict in place, for a hand repair.
 */
export function pickAll(run: Runner, cwd: string, shas: string[]): PickResult {
  const picked: string[] = [], notes: string[] = [];
  for (const c of shas) {
    if (run(["git", "cherry-pick", c], cwd).status === 0) {
      const r = regenerateBuiltins(run, cwd, c, true);
      notes.push(...r.notes);
      if (!r.ok) return { picked, stoppedAt: c, notes };
      const g = regenerateGenerated(run, cwd, c, true);
      notes.push(...g.notes);
      if (!g.ok) return { picked, stoppedAt: c, notes };
      notes.push(...reorderRows(run, cwd));
      picked.push(git(run, cwd, "rev-parse", "HEAD"));
      continue;
    }
    const all = git(run, cwd, "diff", "--name-only", "--diff-filter=U").split("\n").filter(Boolean);
    // What eval's builtins table generates is rerun from the merged table below, never merged by lines; so is
    // every file `.gitattributes` marks `merge=generated` (#3390).
    const marked = generatedOf(run, cwd, all);
    const generated = all.filter(f => builtinsGenerated(cwd).includes(f) || marked.includes(f));
    for (const f of generated) git(run, cwd, "checkout", "--ours", "--", f);
    // Marked resolved: when its generator gives back ours exactly, nothing below would stage it.
    if (generated.length > 0) git(run, cwd, "add", "--", ...generated);
    const files = all.filter(f => !generated.includes(f));
    if (all.length === 0) return { picked, stoppedAt: c, notes: [...notes, `${c}: failed without conflicts`] };
    // Only both-modified files are resolved here. A file deleted on one side and changed on the other has
    // no markers, so it would pass whole: batch B26 re-added a file main had deleted that way.
    const odd = git(run, cwd, "status", "--porcelain").split("\n").filter(l => /^(DU|UD|AU|UA|DD|AA) /.test(l));
    if (odd.length > 0) return { picked, stoppedAt: c, notes: [...notes, ...odd.map(l => `${l.slice(3)}: ${l.slice(0, 2)} conflict (deleted or added on one side), for a hand repair`)] };
    let left = false;
    for (const f of files) {
      const path = join(cwd, f);
      const r = resolveText(readFileSync(path, "utf8"));
      writeFileSync(path, r.text);
      notes.push(...r.notes.map(n => `${f}: ${n}`));
      if (r.unresolved > 0 || hasMarkers(r.text)) { left = true; notes.push(`${f}: ${r.unresolved} block(s) unresolved`); }
      else if (f.endsWith(".py") && run(["python3", "-c", "import ast,sys; ast.parse(open(sys.argv[1]).read())", path], cwd).status !== 0) {
        left = true; notes.push(`${f}: doesn't parse after the merge`);
      }
    }
    if (left) return { picked, stoppedAt: c, notes };
    if (files.length > 0) git(run, cwd, "add", ...files);
    const regen = regenerateBuiltins(run, cwd, c, false);
    notes.push(...regen.notes);
    if (!regen.ok) return { picked, stoppedAt: c, notes };
    const regenAll = regenerateGenerated(run, cwd, c, false);
    notes.push(...regenAll.notes);
    if (!regenAll.ok) return { picked, stoppedAt: c, notes };
    const cont = run(["git", "-c", "core.editor=true", "cherry-pick", "--continue"], cwd);
    if (cont.status !== 0) return { picked, stoppedAt: c, notes: [...notes, cont.stderr.trim()] };
    notes.push(...reorderRows(run, cwd));
    picked.push(git(run, cwd, "rev-parse", "HEAD"));
  }
  return { picked, stoppedAt: null, notes };
}

const BUILTINS_GEN = "tools/typescript/src/builtins_table.ts";

/** The table and the files `builtins_table.ts` writes, as the checkout's generator lists them; none before #1766. */
function builtinsFiles(cwd: string): { table: string; outputs: string[] } {
  if (!existsSync(join(cwd, BUILTINS_GEN))) return { table: "", outputs: [] };
  const r = spawnSync(process.execPath, [BUILTINS_GEN, "--outputs"], { cwd, encoding: "utf8" });
  if (r.status !== 0) return { table: "", outputs: [] };
  return JSON.parse(r.stdout) as { table: string; outputs: string[] };
}
const builtinsGenerated = (cwd: string) => builtinsFiles(cwd).outputs;

/**
 * Where commit `c` touched eval's builtins table or what it generates (#1766), rerun the generator on the
 * merged table and stage its outputs: two layers that each add a row merge the table by rows, and the
 * generated files then follow from it. After a clean pick (`committed`) a changed output amends the commit.
 * A table the generator refuses (a key or a name taken twice) stops the pick.
 */
export function regenerateBuiltins(run: Runner, cwd: string, c: string, committed: boolean): { ok: boolean; notes: string[] } {
  const { table, outputs } = builtinsFiles(cwd);
  if (outputs.length === 0) return { ok: true, notes: [] };
  const touched = git(run, cwd, "diff-tree", "--no-commit-id", "--name-only", "-r", c).split("\n");
  if (!touched.some(f => f === table || outputs.includes(f))) return { ok: true, notes: [] };
  const gen = run([process.execPath, BUILTINS_GEN], cwd);
  if (gen.status !== 0) return { ok: false, notes: [`${table}: the generator refuses the merged table: ${(gen.stderr || gen.stdout).trim().split("\n").slice(-1)[0]}`] };
  const changed = git(run, cwd, "status", "--porcelain", "--", ...outputs).split("\n").filter(Boolean);
  if (changed.length === 0) return { ok: true, notes: [] };
  git(run, cwd, "add", "--", ...outputs);
  if (committed) git(run, cwd, "commit", "-q", "--amend", "--no-edit");
  return { ok: true, notes: [`${table}: regenerated ${changed.length} output(s) from the merged table`] };
}

const GENERATED_GEN = "tools/typescript/src/generated.ts";
const MARK = ": merge: generated";
const GENERATED_KEYS = "tools/generated_keys.tsv";

/** Of `files`, those the checkout's `.gitattributes` gives `merge=generated` (#3390): never merged by lines. */
export function generatedOf(run: Runner, cwd: string, files: string[]): string[] {
  if (files.length === 0) return [];
  return git(run, cwd, "check-attr", "merge", "--", ...files).split("\n").filter(l => l.endsWith(MARK)).map(l => l.slice(0, -MARK.length));
}

/**
 * Where commit `c` touched a file `.gitattributes` marks `merge=generated` (#3390), rerun the generators that
 * write it on the merged inputs (`generated.ts --fix --keyed`) and stage what they rewrote; after a clean pick
 * (`committed`) amend the commit. The clone's `merge=generated` driver keeps one side of such a file, so
 * without this a picked layer's outputs would be stale. A generator that fails, or a key it can't record,
 * stops the pick.
 */
export function regenerateGenerated(run: Runner, cwd: string, c: string, committed: boolean): { ok: boolean; notes: string[] } {
  if (!existsSync(join(cwd, GENERATED_GEN))) return { ok: true, notes: [] };
  const touched = git(run, cwd, "diff-tree", "--no-commit-id", "--name-only", "-r", c).split("\n").filter(Boolean);
  const files = generatedOf(run, cwd, touched);
  if (files.length === 0) return { ok: true, notes: [] };
  const gen = run([process.execPath, GENERATED_GEN, "--fix", "--keyed", ...files], cwd);
  if (gen.status !== 0) {
    const why = (gen.stdout + gen.stderr).trim().split("\n").slice(-1)[0];
    return { ok: false, notes: [`${GENERATED_GEN} --fix: a generator failed or a key is stale after the pick: ${why}`] };
  }
  // A file still unmerged in the middle of a pick is listed once for each stage.
  const changed = [...new Set(git(run, cwd, "diff", "--name-only").split("\n").filter(Boolean))];
  if (changed.length === 0) return { ok: true, notes: [] };
  // Only the generated outputs and the keys file go into the picked commit: any other change in the batch
  // worktree (a stray edit, a generator writing outside its outputs) would land inside a PR's commit.
  const outputs = new Set([...generatedOf(run, cwd, changed), GENERATED_KEYS]);
  const stray = changed.filter(f => !outputs.has(f));
  if (stray.length > 0) {
    return { ok: false, notes: [`generated files: other files changed in the worktree, not staged: ${stray.join(", ")}; clean them and rerun the pick`] };
  }
  git(run, cwd, "add", "--", ...changed);
  if (committed) git(run, cwd, "-c", "core.editor=true", "commit", "-q", "--amend", "--no-edit");
  return { ok: true, notes: [`generated files: regenerated ${changed.length} from the merged inputs (${changed.join(", ")})`] };
}

// ---- Prechecks

/**
 * The names a `.rt` file's `use` lines bind twice (each `use a::b;`, `use a::{b, c as d};`, at the start
 * of a line; `ghost { … }` imports are the spec's, and left out). Two layers that each add an import of one
 * name merge cleanly into two lines, and Rattle refuses the file ("the name `x` is already taken"):
 * batches B19 and B20 failed on it after their full presubmits.
 */
export function duplicateImports(text: string): string[] {
  const seen = new Map<string, number>();
  for (const m of text.matchAll(/^use\s+([^;]+);/gm)) {
    const body = m[1]!.replace(/\s+/g, " ").trim();
    const brace = body.match(/^(.*?)::\{(.*)\}$/);
    const items = brace ? splitTop(brace[2]!) : [body];
    for (const item of items) {
      const it = item.trim();
      if (it === "" || it === "self" || it.endsWith("*") || it.includes("{")) continue;
      const as = it.match(/\sas\s+(\w+)$/);
      const name = as ? as[1]! : it.split("::").pop()!;
      seen.set(name, (seen.get(name) ?? 0) + 1);
    }
  }
  return [...seen].filter(([, k]) => k > 1).map(([n]) => n).sort();
}

/** Split on commas outside braces. */
function splitTop(s: string): string[] {
  const out: string[] = [];
  let depth = 0, cur = "";
  for (const ch of s) {
    if (ch === "{") depth++;
    if (ch === "}") depth--;
    if (ch === "," && depth === 0) { out.push(cur); cur = ""; } else cur += ch;
  }
  out.push(cur);
  return out;
}

/**
 * The names a TypeScript file's `import { … } from "…"` lines bind twice. Batch B29 met it: two layers each
 * added `import { join } from "node:path"` to one test, which merged cleanly and failed `tsc`.
 */
export function duplicateTsImports(text: string): string[] {
  const seen = new Map<string, number>();
  for (const m of text.matchAll(/^import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+["'][^"']+["'];?/gm)) {
    for (const item of m[1]!.split(",")) {
      const it = item.trim().replace(/^type\s+/, "");
      if (it === "") continue;
      const as = it.match(/\sas\s+([\w$]+)$/);
      const name = as ? as[1]! : it;
      seen.set(name, (seen.get(name) ?? 0) + 1);
    }
  }
  return [...seen].filter(([, k]) => k > 1).map(([n]) => n).sort();
}

/** A definition line in Rattle (`fn`, `const`, `struct`, `enum`, `trait`, `type`, `macro_rules!`) or AnTT (a top-level `name :`,
 * `abbrev`, `data`, `record`): the name it defines, or null. */
export function definedName(line: string, file: string): string | null {
  if (file.endsWith(".rt")) {
    const m = line.match(/^\s*(?:pub(?:\([^)]*\))?\s+)?(?:fn|const|struct|enum|trait|type)\s+([A-Za-z_]\w*)/)
      ?? line.match(/^\s*macro_rules!\s*([A-Za-z_]\w*)/);
    return m ? m[1]! : null;
  }
  if (file.endsWith(".antt")) {
    // Any run of modifiers: `abbrev pub`, `unfoldable pub` (#1968 made IsOk unfoldable, and the check read
    // that as IsOk removed), `pattern abbrev pub`, `instance`, `data`, `record`.
    const m = line.match(/^(?:(?:pub|abbrev|unfoldable|pattern|instance|data|record)\s+)*([A-Za-z_][\w'\-]*)\s*(?:\{[^}]*\}\s*)*:/)
      // A `data` or `record` head with explicit parameters, `pub record Lens (S : Type 0) … where`, which
      // the line above reads as no definition (B60: facts' `Functor`, `Lens`, `Step`).
      ?? line.match(/^(?:(?:pub|abbrev|unfoldable)\s+)*(?:data|record)\s+([A-Za-z_][\w'\-]*)(?=[\s:({]|$)/)
      // A named list of definitions to open, `pub unfolding running = (` (#4420's `lower/lemmas/Opened.antt`).
      ?? line.match(/^(?:pub\s+)*unfolding\s+([A-Za-z_][\w'\-]*)\s*=/);
    return m ? m[1]! : null;
  }
  return null;
}

/** A top-level head in AnTT: a signature (`name :`, implicit binders allowed), a `data` or `record`, a named
 * `unfolding` or `ruleset` list, or a `mod`. A clause (`name x = …`) is none. */
const ANTT_HEAD = /^(?:(?:pub|abbrev|unfoldable|pattern|instance)\s+)*(?:(?:data|record)\s+([^\s(){}:;]+)(?=[\s:({]|$)|(?:unfolding|ruleset)\s+([^\s(){}:;=]+)\s*=|mod\s+([^\s;]+)|([^\s(){};"]+)\s*(?:\{(?:[^{}]|\{[^{}]*\})*\}\s*)*:(?=\s|$))/;
const ANTT_MUTUAL = /^(?:(?:pub|abbrev|unfoldable)\s+)*mutual\s*(?:--.*)?$/;
const RT_HEAD = /^(?:pub(?:\([^)]*\))?\s+)?(?:(?:const|unsafe|async)\s+(?=(?:(?:unsafe|async)\s+)?fn\b))*(?:unsafe\s+(?=fn\b|trait\b))?(macro_rules!(?=\s*\w)|(?:fn|const|struct|enum|trait|type|mod)(?=\s)|static(?=\s)(?:\s+mut(?=\s))?)\s*([A-Za-z_]\w*)/;

/** A file's lines with those of its block comments emptied. A comment counts where it starts a line; comments
 * nest. */
function uncommented(text: string, open: string, close: string): string[] {
  let depth = 0;
  return text.split("\n").map(line => {
    if (depth === 0 && !line.trimStart().startsWith(open)) return line;
    depth += line.split(open).length - line.split(close).length;
    depth = Math.max(depth, 0);
    return "";
  });
}

/**
 * The top-level names that a `.rt` or `.antt` file defines, each with the lines that define it. In `.rt`
 * these are the items at the left margin, those under `#[cfg(…)]` left out; in `.antt` the heads at the left margin and those of a `mutual`
 * block's members. What a `mod`, `impl` or `where` block holds is indented and left out. A module is kept
 * as `mod NAME` and a macro as `NAME!`: each may share its name with an item.
 */
export function declarations(text: string, file: string): Map<string, number[]> {
  const out = new Map<string, number[]>();
  const add = (name: string, i: number) => { if (name !== "_" && name !== "mod _") out.set(name, [...(out.get(name) ?? []), i + 1]); };
  if (file.endsWith(".rt")) {
    let cfg = false; // the item to come is under a `#[cfg(…)]`, which may have a twin under another
    uncommented(text, "/*", "*/").forEach((line, i) => {
      const attributes = line.match(/^(?:#\[[^\]]*\]\s*)*/)![0];
      cfg ||= attributes.includes("#[cfg");
      const item = line.slice(attributes.length);
      if (item === "" || item.startsWith("//")) return;
      const m = item.match(RT_HEAD);
      if (m && !cfg) add(m[1] === "mod" ? `mod ${m[2]}` : m[1] === "macro_rules!" ? `${m[2]}!` : m[2]!, i);
      cfg = false;
    });
    return out;
  }
  const lines = uncommented(text, "{-", "-}").map(l => (l.trimStart().startsWith("--") ? "" : l.trimEnd()));
  let member: number | null = null; // in a `mutual` block, its members' indentation (0 until the first one)
  lines.forEach((line, i) => {
    if (line === "") return;
    const indent = line.length - line.trimStart().length;
    if (indent === 0) member = ANTT_MUTUAL.test(line) ? 0 : null;
    else if (member === 0) member = indent;
    if (indent !== (member ?? 0)) return;
    // A signature's implicit binders and its colon may open the lines below it.
    let head = line.trim();
    for (let j = i + 1; j < lines.length; j++) {
      const next = lines[j]!.trimStart();
      if (next === "") continue;
      if (lines[j]!.length - next.length <= indent || !/^(\{|:(\s|$))/.test(next)) break;
      head += ` ${next}`;
    }
    const m = head.match(ANTT_HEAD);
    if (m) add(m[3] !== undefined ? `mod ${m[3]}` : (m[1] ?? m[2] ?? m[4])!, i);
  });
  return out;
}

/**
 * Names whose definitions the batch removed, from a unified diff of `.rt` and `.antt` files: defined on a
 * removed line and on no added one (a definition that moved or changed its signature is re-added).
 */
export function removedDefinitions(diff: string): string[] {
  return [...removedDefinitionsByKind(diff).keys()].sort();
}

/** `removedDefinitions`, each name with the file kinds (`.rt`, `.antt`) it was defined in. */
export function removedDefinitionsByKind(diff: string): Map<string, Set<string>> {
  return new Map([...removedDefinitionsByFile(diff)].map(([n, fs]) => [n, new Set([...fs].map(f => (f.endsWith(".rt") ? ".rt" : ".antt")))]));
}

/** `removedDefinitions`, each name with the files it was removed from. */
export function removedDefinitionsByFile(diff: string): Map<string, Set<string>> {
  const removed = new Map<string, Set<string>>(), added = new Set<string>();
  let file = "";
  for (const line of diff.split("\n")) {
    // A deleted file's `+++` is /dev/null: its name is on the `---` line.
    if (line.startsWith("--- ")) { if (line !== "--- /dev/null") file = line.slice(6); continue; }
    if (line.startsWith("+++ ")) { if (line !== "+++ /dev/null") file = line.slice(6); continue; }
    if (line.startsWith("-")) { const n = definedName(line.slice(1), file); if (n) removed.set(n, (removed.get(n) ?? new Set()).add(file)); }
    else if (line.startsWith("+")) { const n = definedName(line.slice(1), file); if (n) added.add(n); }
  }
  for (const n of added) removed.delete(n);
  return removed;
}

/** A line's code, without its comment (`//` in Rattle, `--` in AnTT) and, in Rattle, its string literals. */
export function codeOf(line: string, file: string): string {
  if (file.endsWith(".rt")) return line.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/\/\/.*$/, "");
  return line.replace(/(^|\s)--(\s.*)?$/, "$1");
}

/**
 * A layer that removes a definition and another that adds a use of it merge cleanly and don't build
 * (batch B31: #1894 removed `closed_of` and `intern_g`, which #1827 and #1840 had started to use). For
 * each name the batch removed that nothing in the checkout defines any more, the lines of the same
 * language (a Rattle name in `.rt`, an AnTT one in `.antt`) whose code, past comments and strings, still
 * names it. A name defined again anywhere is let pass: this is a cheap net, not name resolution.
 */
export function removedButUsed(run: Runner, cwd: string, base: string): Finding[] {
  const diff = run(["git", "diff", "-U0", base, "HEAD", "--", "*.rt", "*.antt"], cwd).stdout;
  const out: Finding[] = [];
  let anttFiles: string[] | null = null;
  for (const [name, from] of [...removedDefinitionsByFile(diff)].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const kinds = new Set([...from].map(f => (f.endsWith(".rt") ? ".rt" : ".antt")));
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const word = new RegExp(`(?<![\\w'\\-])${esc}(?![\\w'\\-])`);
    const globs = [...kinds].map(k => `*${k}`);
    const hits = run(["git", "grep", "-n", "-P", word.source, "--", ...globs], cwd).stdout.split("\n").filter(Boolean);
    const parsed = hits.map(h => { const [f, n, ...rest] = h.split(":"); return { f: f!, n, text: rest.join(":"), h }; });
    // Defined elsewhere, at any indentation: a constructor (`    foreign : Value` in types' `Sets`, B57's
    // false alarm when #1928 removed eval's function `foreign`) or a definition inside a `mutual` block.
    if (parsed.some(p => definedName(p.text.trimStart(), p.f) === name)) continue;
    // A file that binds the name itself (a local, a parameter, a closure's or a λ's argument) means its
    // own; its lines aren't uses of the removed definition. So does a Rattle file that imports an AnTT name
    // of that spelling for its contracts, `ghost { from M use a, NAME }` (B83: #2750 removed base's Rattle
    // `same_by`; types' fast.rt and gsearch.rt name facts' AnTT `same_by` in ensures).
    const binds = (f: string) => {
      const text = existsSync(join(cwd, f)) ? readFileSync(join(cwd, f), "utf8") : "";
      const b = f.endsWith(".rt")
        ? new RegExp(`\\blet\\s+(?:mut\\s+)?${esc}\\b|[(,]\\s*(?:mut\\s+)?${esc}\\s*:|\\|[^|\\n]*\\b${esc}\\b[^|\\n]*\\||\\bfor\\s+${esc}\\b`
          + `|\\bghost\\s*\\{\\s*from\\s+[\\w.]+\\s+use\\s+[^}]*(?<![\\w'\\-])${esc}(?![\\w'\\-])`)
        : new RegExp(`\\blet\\s+${esc}(?![\\w'\\-])|\\(${esc}\\s*:|λ[^.\\n]*(?<![\\w'\\-])${esc}(?![\\w'\\-])`);
      if (b.test(text)) return true;
      // An AnTT file that imports the name from a module other than the one it was removed from means
      // that module's (#3016: #2944 removed eval's `is_gt`; rattle/expect imports core's `Traits.Cmp.is_gt`).
      if (f.endsWith(".antt")) {
        anttFiles ??= run(["git", "ls-files", "*.antt"], cwd).stdout.split("\n").filter(Boolean);
        const files = anttFiles;
        return anttImports(text.split("\n"), f).some(i => i.name === name && !moduleFiles(i.mod, files).some(m => from.has(m)));
      }
      return false;
    };
    const bound = new Map<string, boolean>();
    // In Rattle, `spec.NAME` in a contract is the AnTT spec's name, not the removed Rattle one (B112: #3535
    // removed eval's Rattle `s_run_with`; eval_ir.rt's contracts still name `spec.s_run_with`).
    // So is `bd.NAME` in a file with `ghost { use M as bd }` (#4510 removed lower's Rattle `tell_all`;
    // eval_ir.rt's contracts name `tell_all` of eval's `specs.Binding`).
    const specPaths = new Map<string, RegExp>();
    const specPath = (f: string): RegExp => {
      let re = specPaths.get(f);
      if (re === undefined) {
        const text = existsSync(join(cwd, f)) ? readFileSync(join(cwd, f), "utf8") : "";
        const ghosts = [...text.matchAll(/^\s*ghost\s*\{([^{}]*)\}/gm)].map(m => m[1]!);
        const names = ghosts.flatMap(g => [...g.matchAll(/\buse\s+[\w.]+\s+as\s+(\w+)/g)].map(m => m[1]!));
        re = new RegExp(`\\b(?:${["spec", ...names].join("|")})\\.${esc}(?![\\w'\\-])`, "g");
        specPaths.set(f, re);
      }
      return re;
    };
    const uses = parsed.filter(p => {
      const code = p.f.endsWith(".rt") ? codeOf(p.text, p.f).replace(specPath(p.f), "") : codeOf(p.text, p.f);
      if (!word.test(code)) return false;
      if (!bound.has(p.f)) bound.set(p.f, binds(p.f));
      return !bound.get(p.f);
    });
    for (const u of uses.slice(0, 5)) out.push({ check: "removed but used", detail: `\`${name}\`: ${u.h.slice(0, 160)}` });
  }
  return out;
}

/**
 * A name that two layers each define in one file, or that a layer defines where the file already does,
 * merges cleanly and doesn't build (B97: #3170 and #3165 each added `va_call` to lower's `lib.rt`; Rattle
 * said "the name `va_call` is already taken" after a four-minute build, spill 116). For each name the
 * batch adds a top-level definition of (`definedName` on an unindented added line of a `.rt` or `.antt`
 * file), the file's top-level definitions of it at HEAD (`declarations`): two or more is a finding. Indented
 * definitions (a method in an `impl`, a constructor) are left out, as a name may repeat there.
 */
export function definedTwice(run: Runner, cwd: string, base: string): Finding[] {
  const diff = run(["git", "diff", "-U0", base, "HEAD", "--", "*.rt", "*.antt"], cwd).stdout;
  const added = new Map<string, Set<string>>();
  let file = "";
  for (const line of diff.split("\n")) {
    if (line.startsWith("+++ ")) { file = line === "+++ /dev/null" ? "" : line.slice(6); continue; }
    if (line.startsWith("--- ") || !line.startsWith("+") || file === "" || /^\s/.test(line.slice(1))) continue;
    const n = definedName(line.slice(1), file);
    if (n) added.set(file, (added.get(file) ?? new Set()).add(n));
  }
  const out: Finding[] = [];
  for (const [f, names] of [...added].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const path = join(cwd, f);
    if (!existsSync(path)) continue;
    const declared = declarations(readFileSync(path, "utf8"), f);
    for (const n of [...names].sort()) {
      for (const at of [declared.get(n), declared.get(`${n}!`)]) {
        if (at && at.length > 1) out.push({ check: "defined twice", detail: `\`${n}\`: ${f}:${at.join(",")}` });
      }
    }
  }
  return out;
}

/**
 * The `from Rattle.C.M use a, b` imports in some AnTT lines, with their indented continuation lines: each
 * name with its module and the line it is on. Modules outside `Rattle.` (Rattle's own `core`, `std`) are
 * left out.
 */
export function anttImports(lines: string[], file: string): { mod: string; name: string; where: string }[] {
  const out: { mod: string; name: string; where: string }[] = [];
  let mod: string | null = null;
  for (const line of lines) {
    const text = line.replace(/--.*$/, "");
    const m = text.match(/^\s*from\s+(\S+)\s+use\s+(.*)$/);
    let names: string;
    if (m) { mod = m[1]!.startsWith("Rattle.") ? m[1]! : null; names = m[2]!; }
    else if (mod !== null && /^\s+\S/.test(text) && !/[=:→]/.test(text)) names = text;
    else { mod = null; continue; }
    if (mod === null) continue;
    for (const raw of names.split(",")) {
      const name = raw.trim().split(/\s+as\s+/)[0]!.trim();
      if (/^[A-Za-z_][\w'\-]*$/.test(name)) out.push({ mod, name, where: `${file}: ${text.trim().slice(0, 120)}` });
    }
  }
  return out;
}

/**
 * The checked-in files that may hold AnTT module `mod`: `Rattle.C.specs.M` is `…/C/specs/M.antt`, and
 * `Rattle.C.specs.Lemmas.M` is `…/C/lemmas/M.antt` (a crate's `lemmas/` directory, which the build
 * names under `specs.Lemmas`; B60: the check skipped every lemma module, and missed facts' `and-l`).
 */
export function moduleFiles(mod: string, files: string[]): string[] {
  const parts = mod.split(".").slice(1);
  const tails = ["/" + parts.join("/") + ".antt"];
  if (parts[1] === "specs" && parts[2] === "Lemmas") tails.push("/" + [parts[0], "lemmas", ...parts.slice(3)].join("/") + ".antt");
  return files.filter(f => tails.some(t => ("/" + f).endsWith(t)));
}

/**
 * AnTT imports of a name their module doesn't define, or no longer exports. Two kinds are read:
 * - the imports the batch adds (B59: the #646 stack imported types' `all_by` and `any_by`, which B58 had
 *   already removed from main for facts' `every` and `some_by`; a removal already on main is not one
 *   `removedButUsed` sees);
 * - every import, anywhere in the checkout, of a module whose file the batch changed (B60: #2319 made
 *   types' `and-l` a private import of facts', and `GSpecificSub`, already on main, still imported it
 *   from types; a name that stays in the file, imported rather than defined, is not one
 *   `removedButUsed` sees either).
 * For each, it finds the module's files (`moduleFiles`) and looks for a definition of the name in them,
 * at any indentation, or a `pub from … use` re-export. A private `from … use` doesn't export. A module
 * with no such file (a crate's generated `crate.needs`, a Rattle source module) is skipped.
 */
export function importedButUndefined(run: Runner, cwd: string, base: string): Finding[] {
  const diff = run(["git", "diff", "-U0", base, "HEAD", "--", "*.antt"], cwd).stdout;
  const wanted: { mod: string; name: string; where: string }[] = [];
  let file = "", added: string[] = [];
  const flush = () => { wanted.push(...anttImports(added, file)); added = []; };
  for (const line of diff.split("\n")) {
    if (line.startsWith("+++ ")) { flush(); file = line.slice(6); continue; }
    // An added line continues an added import only if the lines between them are added too.
    if (line.startsWith("+")) added.push(line.slice(1));
    else { flush(); }
  }
  flush();
  const files = run(["git", "ls-files", "*.antt"], cwd).stdout.split("\n").filter(Boolean);
  const changed = new Set(run(["git", "diff", "--name-only", base, "HEAD", "--", "*.antt"], cwd).stdout.split("\n").filter(Boolean));
  if (changed.size > 0) {
    const importers = run(["git", "grep", "-l", "-E", "^\\s*from\\s+Rattle\\.", "--", "*.antt"], cwd).stdout.split("\n").filter(Boolean);
    const touches = new Map<string, boolean>();
    for (const f of importers) {
      const text = existsSync(join(cwd, f)) ? readFileSync(join(cwd, f), "utf8") : "";
      for (const w of anttImports(text.split("\n"), f)) {
        if (!touches.has(w.mod)) touches.set(w.mod, moduleFiles(w.mod, files).some(m => changed.has(m)));
        if (touches.get(w.mod)) wanted.push(w);
      }
    }
  }
  if (wanted.length === 0) return [];
  const defs = new Map<string, Set<string> | null>();
  const defined = (mod: string): Set<string> | null => {
    if (defs.has(mod)) return defs.get(mod)!;
    const hits = moduleFiles(mod, files);
    let names: Set<string> | null = null;
    if (hits.length > 0) {
      names = new Set();
      for (const f of hits) {
        const text = existsSync(join(cwd, f)) ? readFileSync(join(cwd, f), "utf8") : "";
        let reexport = false;
        for (const l of text.split("\n")) {
          const d = definedName(l.trimStart(), f);
          if (d !== null) names.add(d);
          // A `pub from M use a, b` re-exports its names, `unfoldable pub from` too, with its indented continuation lines.
          const pm = l.match(/^(?:(?:abbrev|unfoldable)\s+)*pub\s+from\s+\S+\s+use\s+(.*)$/);
          if (pm) reexport = true;
          else if (!(reexport && /^\s+\S/.test(l) && !/[=:→]/.test(l))) { reexport = false; continue; }
          for (const raw of (pm ? pm[1]! : l).replace(/--.*$/, "").split(",")) {
            const parts = raw.trim().split(/\s+as\s+/);
            names.add((parts[1] ?? parts[0]!).trim());
          }
        }
      }
    }
    defs.set(mod, names);
    return names;
  };
  const out: Finding[] = [];
  const seen = new Set<string>();
  for (const w of wanted) {
    const names = defined(w.mod);
    const key = `${w.mod} ${w.name} ${w.where.split(": ")[0]}`;  // each file that imports it
    if (names === null || names.has(w.name) || seen.has(key)) continue;
    seen.add(key);
    out.push({ check: "imported but not defined", detail: `\`${w.name}\` from ${w.mod}: ${w.where}` });
  }
  return out;
}

/**
 * Imports of a module the batch deleted, in the files left at HEAD (B36: #1822's mutants.py still read
 * `from crate_size import crates` after #1792 had retired crate_size.py). A Python module is a deleted
 * `tools/python/NAME.py`, imported as `import NAME` or `from NAME import`, or one in a package,
 * `tools/python/PKG/NAME.py`, imported as `PKG.NAME`, `from PKG import NAME` or relatively from beside it; a TypeScript one a deleted
 * `.ts` file, imported by a relative path that ends in its name.
 */
export function deletedButImported(run: Runner, cwd: string, base: string): Finding[] {
  const gone = run(["git", "diff", "--diff-filter=D", "--name-only", base, "HEAD", "--", "*.py", "*.ts"], cwd).stdout.split("\n").filter(Boolean);
  const out: Finding[] = [];
  for (const f of gone) {
    const stem = f.split("/").pop()!.replace(/\.(py|ts)$/, "");
    const esc = stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pkg = /^tools\/python\/(.+)\/[^/]+\.py$/.exec(f)?.[1];
    let searches: [string, string][];
    if (f.endsWith(".ts")) searches = [[`\\bfrom\\s+["'][./]+(?:[\\w./-]*/)?${esc}(?:\\.ts)?["']`, "*.ts"]];
    else if (pkg === undefined) searches = [[`^\\s*(from\\s+${esc}\\s+import\\b|import\\s+${esc}\\b)`, "*.py"]];
    else {
      // A module inside a package (tools/python/difftest_gens/types.py) is reached only through the package
      // (`difftest_gens.types`, `from difftest_gens import types`) or relatively from beside it: a bare
      // `import types` is Python's own (L2-B21 flagged mutants_test.py's).
      const dotted = pkg.replace(/\//g, ".").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      searches = [
        [`^\\s*(from\\s+${dotted}\\.${esc}\\s+import\\b|import\\s+${dotted}\\.${esc}\\b|from\\s+${dotted}\\s+import\\b.*\\b${esc}\\b)`, "*.py"],
        [`^\\s*(from\\s+\\.${esc}\\s+import\\b|from\\s+\\.\\s+import\\b.*\\b${esc}\\b)`, `tools/python/${pkg}/*.py`],
      ];
    }
    const hits = searches.flatMap(([pattern, glob]) => run(["git", "grep", "-n", "-P", pattern, "--", glob], cwd).stdout.split("\n").filter(Boolean));
    for (const h of hits.slice(0, 5)) out.push({ check: "deleted but imported", detail: `${f}: ${h.slice(0, 160)}` });
  }
  return out;
}

/**
 * Files a batch adds that no layer should: a symbolic link (B41: a merge worktree's `node_modules`, a
 * link to the main checkout's, went in with a hand repair's `git add -A`; checked out in the main
 * checkout, it replaced the real directory with a link to itself), or anything under `node_modules`.
 */
export function strayFiles(run: Runner, cwd: string, base: string): Finding[] {
  const out: Finding[] = [];
  const added = run(["git", "diff", "--diff-filter=A", "--name-only", "-z", base, "HEAD"], cwd).stdout.split("\0").filter(Boolean);
  for (const f of added) {
    const mode = run(["git", "ls-tree", "HEAD", "--", f], cwd).stdout.split(" ")[0];
    if (mode === "120000") out.push({ check: "symbolic link added", detail: f });
    else if (/(^|\/)node_modules(\/|$)/.test(f)) out.push({ check: "node_modules added", detail: f });
  }
  return out;
}

export interface Finding { check: string; detail: string }

// ---- Citations a landing closes (B77, B78)

/**
 * Citations that go stale when a batch lands. GitHub closes each PR's closing issues (`Closes #N`) as it
 * merges, so a refusal code (`tests/refusals/registry.tsv`) or an unsupported program
 * (`tests/conformance/unsupported/`, its `# Lifted by:` line) that then cites only closed issues fails
 * `refusals.ts --check` or `unsupported.ts --check` on the next main, for every batch after it. R1503
 * cited #2525, which #2601 closed in B78; `open_type_kinds.jl` cited #2585, which #2621 closed in B77.
 *
 * `closes` maps each of the batch's PRs to the issues it closes; `cites`, each citing row or file to its
 * issues; `state`, the states of the issues the batch doesn't close (null when GitHub can't be asked:
 * they count as open). A citation is reported when each issue it cites is closed after the landing and
 * the batch closes at least one of them; one that was stale before is the static check's to report.
 */
export function closingCitations(closes: Map<number, number[]>, cites: [string, number[]][], state: Map<number, string> | null): Finding[] {
  const by = new Map<number, number>();
  for (const [pr, ns] of closes) for (const n of ns) by.set(n, pr);
  const out: Finding[] = [];
  for (const [what, ns] of cites) {
    if (ns.length === 0 || !ns.some(n => by.has(n))) continue;
    if (!ns.every(n => by.has(n) || state?.get(n) === "CLOSED")) continue;
    const why = ns.filter(n => by.has(n)).map(n => `#${n} (closed by #${by.get(n)})`).join(", ");
    out.push({
      check: "citation the batch closes",
      detail: `${what} cites ${ns.map(n => `#${n}`).join(", ")}, all closed once the batch lands: ${why}. ` +
        "Cite the open issue that would lift it, in the layer that closes the issue, or lift the refusal",
    });
  }
  return out;
}


/**
 * The issues a text closes on GitHub: a closing keyword (close, closes, closed, fix, fixes, fixed, resolve,
 * resolves, resolved), an optional colon, then `#N`. GitHub reads them in a PR's body, and in a commit
 * message that reaches the default branch: a squash's body carries its commits' messages.
 */
export function messageCloses(text: string): number[] {
  const ns = new Set<number>();
  for (const x of text.matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+#(\d+)/gi)) ns.add(Number(x[1]));
  return [...ns].sort((a, b) => a - b);
}

/**
 * Issues a batch's PR closes while a stack's later layer, still open, names them: the issue would close
 * before its work is done. B102 landed #3159 ("… (#1485, #1503, layer 1)"), whose body named #1503 in
 * a `Closes` line; GitHub closed #1503 at the merge, though the call side of #1503 was still open work, and
 * `unsupported/param_type_arg.jl`, still refused, cited it. The issue had to be reopened by hand.
 *
 * `batch` gives each of the batch's PRs its title and the issues it closes; `open`, the titles of the open
 * PRs outside the batch. A closed issue is noted when an open PR's title cites it, or when the closing PR's
 * title says it is a layer (`layer N`) and names that issue: a layer should close only the issues it
 * finishes. Notes, not failures: the last layer of a stack closes its issue rightly.
 */
export function earlyCloses(batch: { pr: number; title: string; closes: number[] }[], open: { pr: number; title: string }[]): string[] {
  const cites = (title: string, n: number) => new RegExp(`#${n}(?!\\d)`).test(title);
  const notes: string[] = [];
  for (const b of batch) {
    const layer = /\blayer (\d+)/i.exec(b.title);
    for (const n of b.closes) {
      const later = open.filter(o => o.pr !== b.pr && cites(o.title, n)).map(o => `#${o.pr}`);
      if (later.length > 0) notes.push(`#${b.pr} closes #${n}, which open ${later.join(", ")} also cite${later.length === 1 ? "s" : ""}: does it finish #${n}, or should its body not close it?`);
      else if (layer && cites(b.title, n)) notes.push(`#${b.pr} closes #${n} as layer ${layer[1]} of its stack: is it the last layer of #${n}'s work?`);
    }
  }
  return notes;
}

// ---- Stale ports (#2015)

/**
 * What matches a batch commit to the PR commit it was picked from: its author time and subject, which a
 * pick keeps, and a hand-resolved pick and a rebase of the batch keep too (its SHA and parent change).
 */
export function commitKey(run: Runner, cwd: string, sha: string): string {
  return git(run, cwd, "log", "-1", "--format=%at%x09%s", sha);
}

/** A file's blob at a revision, or null if it has none there. */
function blobAt(run: Runner, cwd: string, rev: string, path: string): string | null {
  const r = run(["git", "rev-parse", "--verify", "-q", `${rev}:${path}`], cwd);
  return r.status === 0 ? r.stdout.trim() : null;
}

/** A commit's changes against its parent, renames found: `D path`, `M path`, `R path new`, and the like. */
function changesOf(run: Runner, cwd: string, sha: string): { status: string; path: string; to: string | null }[] {
  return git(run, cwd, "diff", "--name-status", "-M", "--no-color", `${sha}~1`, sha).split("\n").filter(Boolean).map(l => {
    const [s, a, b] = l.split("\t");
    return { status: s![0]!, path: a!, to: b ?? null };
  });
}

/** The files a batch's commits name as repaired by hand: a line `Repaired: PATH` in any message of `base..HEAD`. */
export function repairedPaths(run: Runner, cwd: string, base: string): Set<string> {
  const text = git(run, cwd, "log", "--format=%B", `${base}..HEAD`);
  return new Set([...text.matchAll(/^Repaired: (\S+)/gm)].map(m => m[1]!));
}

const short = (run: Runner, cwd: string, revs: string[], path: string) =>
  git(run, cwd, "log", "--format=%h %s", ...revs, "--", path).split("\n").filter(Boolean).join("; ");

/**
 * Changes that git merges without a conflict, or a hand repair resolves the wrong way, when a layer
 * deletes, moves or edits a file that the rest of the batch or `main` treated otherwise (#2015; 12-25):
 * - **stale port**: a layer deletes a file, or moves or ports it, that `main` or an earlier layer
 *   changed after the layer's base, so the deletion drops those commits' changes (#1907 deleted
 *   `binary_check.py` for its TypeScript port after main's file gained the `ENDLESS` check). A move whose
 *   new file differs from the layer's own carried the change over, and isn't one;
 * - **edit to a moved or deleted file**: a layer edits a file that `main` or an earlier layer deleted or
 *   moved, named with where it went (#1931 changed `crate_size_test.py`, which another layer had deleted
 *   for `crate_dirs_test.py`);
 * - **moved two ways**: two layers move or delete one file differently (`convert_unsigned.jl`, moved to
 *   `run/` by #1895).
 * Each batch commit in `base..HEAD` is matched to its PR commit by `commitKey` in `origins` (key → SHA,
 * `range --record`'s); one with none (a batch fixup) is left out. The layer's base is that commit's
 * parent. A file named by a `Repaired: PATH` line in a batch commit's message (`repairedPaths`) is left
 * out: the lane has made the repair.
 */
export function stalePorts(run: Runner, cwd: string, base: string, origins: Map<string, string>): Finding[] {
  const out: Finding[] = [];
  const repaired = repairedPaths(run, cwd, base);
  const moves = new Map<string, { layer: string; to: string | null }[]>();
  for (const c of git(run, cwd, "rev-list", "--reverse", "--no-merges", `${base}..HEAD`).split("\n").filter(Boolean)) {
    const o = origins.get(commitKey(run, cwd, c));
    if (o === undefined) continue;
    const layer = git(run, cwd, "log", "-1", "--format=%h (%s)", c);
    for (const { status, path, to } of changesOf(run, cwd, o)) {
      if (status === "D" || status === "R") {
        moves.set(path, [...(moves.get(path) ?? []), { layer, to }]);
        const seen = blobAt(run, cwd, `${o}~1`, path), before = blobAt(run, cwd, `${c}~1`, path);
        if (repaired.has(path) || before === null || seen === before) continue;
        // A move whose new file isn't the layer's own took the other side's change with it.
        if (status === "R" && blobAt(run, cwd, c, to!) !== blobAt(run, cwd, o, to!)) continue;
        out.push({
          check: "stale port",
          detail: `${layer} ${status === "D" ? "deletes" : `moves to ${to}`} ${path}, which changed after the layer's base; ` +
            `the ${status === "D" ? "deletion" : "move"} drops ${short(run, cwd, [`${c}~1`, "--not", `${o}~1`], path) || "a change"}`,
        });
      } else if (status === "M" && !repaired.has(path) && blobAt(run, cwd, `${c}~1`, path) === null) {
        const gone = git(run, cwd, "log", "--format=%H", "--diff-filter=D", "-1", `${c}~1`, "--not", `${o}~1`, "--", path);
        const moved = gone === "" ? undefined : changesOf(run, cwd, gone).find(x => x.status === "R" && x.path === path);
        const by = gone === "" ? "before this layer" : `by ${git(run, cwd, "log", "-1", "--format=%h (%s)", gone)}`;
        out.push({
          check: "edit to a moved or deleted file",
          detail: `${layer} edits ${path}, which was ${moved ? `moved to ${moved.to}` : "deleted"} ${by}: port the edit there`,
        });
      }
    }
  }
  for (const [path, ms] of moves) {
    if (repaired.has(path) || new Set(ms.map(m => m.to ?? "")).size < 2) continue;
    out.push({
      check: "moved two ways",
      detail: `${path}: ${ms.map(m => `${m.layer} ${m.to === null ? "deletes it" : `moves it to ${m.to}`}`).join("; ")}`,
    });
  }
  return out;
}

/**
 * The top-level AnTT definitions whose brackets don't balance: each one's first line, its name and how
 * many more `(`, `[` or `{` it opens than it closes. A definition runs from a line at column 1 to the
 * next (a closing bracket at column 1 continues it); comments (`--`) and string literals are left out. Two layers that each add an arm to one `cond`
 * chain and a `)` to its closing line merge cleanly, and the line merge keeps one `)` (B60: eval's `call`
 * and `call-named`, after #2320 and #2316); only the build saw it.
 */
export function unbalancedAntt(text: string): { line: number; name: string; open: number }[] {
  const out: { line: number; name: string; open: number }[] = [];
  let start = -1, head = "", depth = 0;
  const close = () => { if (start >= 0 && depth !== 0) out.push({ line: start + 1, name: head, open: depth }); };
  text.split("\n").forEach((line, i) => {
    const code = line.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/(^|\s)--(\s.*)?$/, "$1");
    // A closing bracket at column 1 still belongs to the definition above it, as AnTT reads it.
    if (/^[^\s)\]}]/.test(line) && code.trim() !== "") { close(); start = i; head = code.trim().split(/\s+/).slice(0, 3).join(" "); depth = 0; }
    for (const c of code) depth += c === "(" || c === "[" || c === "{" ? 1 : c === ")" || c === "]" || c === "}" ? -1 : 0;
  });
  close();
  return out;
}

/**
 * The Bazel packages of the Rattle crates a batch changed, for `precheck --build-changed` (#2685): for each
 * changed `.rt` or `.antt` file, the nearest directory at or above it that `hasBuild` says holds a BUILD
 * file, as `//DIR`, each once and sorted. A file under no package (a fixture outside any crate) is left out.
 */
export function changedPackages(files: string[], hasBuild: (dir: string) => boolean): string[] {
  const found = new Set<string>();
  for (const f of files) {
    if (!/\.(rt|antt)$/.test(f)) continue;
    const parts = f.split("/").slice(0, -1);
    for (let n = parts.length; n >= 0; n--) {
      const dir = parts.slice(0, n).join("/");
      if (hasBuild(dir)) { found.add(`//${dir}`); break; }
    }
  }
  return [...found].sort();
}

/**
 * The targets `precheck --build-changed` builds, from `bazel query --output=label_kind` over the changed
 * packages: every crate, library or binary, and its `NAME.tests` (the same crate with its tests, so a slip in
 * a test module is caught too). Not the test harnesses, the `.dev` scripts or the filegroups: building the
 * crates' code is enough to find a merge's syntax or type slip.
 */
export function crateTargets(labelKind: string): string[] {
  const out: string[] = [];
  for (const line of labelKind.split("\n")) {
    const m = /^(_library|_binary) rule (\S+)$/.exec(line.trim());
    if (m === null) continue;
    const name = m[2]!.slice(m[2]!.indexOf(":") + 1);
    if (/_(io_)?harness(\.tests)?$/.test(name)) continue;
    out.push(m[2]!);
  }
  return out.sort();
}

/**
 * The checks that need nothing built, on the files a batch changed against main: no conflict marker;
 * each changed Python file parses; no `.rt` or `.ts` file imports one name twice. The slower ones (`--static`,
 * which runs `generated.ts --check`; `regenerate.sh`, which runs every unsupported program under the
 * reference Julia) are `src/merge_queue.ts precheck`'s.
 */
export function quickChecks(run: Runner, cwd: string, files: string[], read: (f: string) => string | null): Finding[] {
  const out: Finding[] = [];
  for (const f of files) {
    const text = read(f);
    if (text === null) continue;
    if (hasMarkers(text)) out.push({ check: "conflict markers", detail: f });
    if (f.endsWith(".py") && run(["python3", "-c", "import ast,sys; ast.parse(open(sys.argv[1]).read())", join(cwd, f)], cwd).status !== 0) {
      out.push({ check: "python parse", detail: f });
    }
    if (f.endsWith(".rt")) for (const n of duplicateImports(text)) out.push({ check: "imported twice", detail: `${f}: \`${n}\`` });
    if (f.endsWith(".ts")) for (const n of duplicateTsImports(text)) out.push({ check: "imported twice", detail: `${f}: \`${n}\`` });
    if (f.endsWith(".antt")) for (const u of unbalancedAntt(text)) out.push({ check: "unbalanced brackets", detail: `${f}:${u.line}: \`${u.name}\` opens ${u.open} more than it closes` });
  }
  return out;
}

/**
 * The lines of a presubmit log that `presubmit wait` repeats under a PASS, for the lane to post with the
 * batch (#2366): the mutant sample's warnings, a changed crate the budget skipped or a sample that built
 * no mutant, which pass the stage but leave the batch's crates unsampled. Colour codes are stripped.
 */
export function liftedWarnings(log: string): string[] {
  return log.split("\n").map(l => l.replace(/\x1b\[[0-9;]*m/g, "")).filter(l => l.startsWith("warning: mutant sample: "));
}

/**
 * A lane's last passing fresh presubmit (`PRESUBMIT_FRESH=1`: no reused pass), from the ledger
 * `presubmit wait` appends to, a line each, `TIME\tLANE\tNAME\tSHA` (#2253: one fresh run per merge lane
 * per day, the maintainer's answer). Null when the lane has none.
 */
export function lastFresh(ledger: string, lane: string, now: Date): { at: string; name: string; hours: number } | null {
  let last: { at: string; name: string; hours: number } | null = null;
  for (const line of ledger.split("\n")) {
    const [at, l, name] = line.split("\t");
    if (l !== lane || !at || !name) continue;
    const hours = (now.getTime() - Date.parse(at)) / 3_600_000;
    if (last === null || hours < last.hours) last = { at, name, hours };
  }
  return last;
}

/** What `presubmit start` says of the lane's fresh runs: when the last was, and whether one is due. */
/**
 * `range`'s arguments (#1741): `--record` first records each PR's picks, `--lane L` names the lane they
 * are held for (else `envLane`, then the coordinator's), and every other argument is a PR number. With no
 * `--lane`, no argument is taken as the lane's name: before this, the one after index -1, the first PR,
 * was dropped, and `range PR…` without `--record` gave nothing for it.
 */
export function rangeArgs(args: string[], envLane: string | undefined): { record: boolean; lane: string; prs: number[] } {
  const record = args[0] === "--record";
  const laneAt = args.indexOf("--lane");
  const lane = laneAt >= 0 ? args[laneAt + 1]! : envLane ?? "the coordinator's";
  const prs = args.filter((a, i) => a !== "--record" && (laneAt < 0 || (i !== laneAt && i !== laneAt + 1))).map(Number);
  return { record, lane, prs };
}

export function freshNote(ledger: string, lane: string, now: Date, fresh: boolean): string {
  const last = lastFresh(ledger, lane, now);
  const when = last === null ? "none recorded" : `${last.name}, ${last.hours.toFixed(1)} h ago (${last.at})`;
  if (fresh) return `lane ${lane}: a fresh run (PRESUBMIT_FRESH=1); its pass is recorded by \`presubmit wait\`. The last: ${when}`;
  if (last !== null && last.hours < 24) return `lane ${lane}: last fresh pass ${when}`;
  return `lane ${lane}: no fresh pass in 24 h (${when}): run this batch's presubmit with PRESUBMIT_FRESH=1 (#2253; META_CYCLE.md)`;
}

// ---- Landing

/** One step of landing: a linked stack's bottom layers merged at once, or one PR over REST. */
export type Group = { kind: "stack"; stack: number; items: [number, string[]][] } | { kind: "rest"; items: [number, string[]][] };

/**
 * The plan, in tested order: each run of consecutive PRs that are the bottom open layers of one stack on
 * main goes by `gh stack merge` (atomic); every other PR alone, over REST. A stack whose bottom layers
 * already merged goes over REST too (unstacked first), as batch B20 landed stack #1606: `gh stack merge`
 * has only been seen working from a stack's first layer.
 */
export function groups(plan: [number, string[]][], stacks: Stack[]): Group[] {
  const where = new Map<number, [number, number]>();
  for (const s of stacks) {
    if (s.base !== "main") continue;
    s.prs.forEach((p, i) => where.set(p.number, [s.number, i]));
  }
  const out: Group[] = [];
  for (let i = 0; i < plan.length;) {
    const w = where.get(plan[i]![0]);
    if (w !== undefined && w[1] === 0) {
      let j = i;
      while (j + 1 < plan.length) {
        const n = where.get(plan[j + 1]![0]);
        if (n === undefined || n[0] !== w[0] || n[1] !== j + 1 - i) break;
        j++;
      }
      out.push({ kind: "stack", stack: w[0], items: plan.slice(i, j + 1) });
      i = j + 1;
    } else {
      out.push({ kind: "rest", items: [plan[i]!] });
      i++;
    }
  }
  return out;
}

/** What `land` needs besides its plan: where to work, GitHub, and how to wait between API calls. */
export interface LandEnv {
  run: Runner;
  /** A worktree of the repository for the queue alone: picks happen there, detached, so the main checkout
   * (and a Bazel build reading it) is never disturbed. */
  worktree: string;
  hub: Hub;
  sleep: (ms: number) => void;
  log: (line: string) => void;
  /** The patch ids recorded at assembly, by PR; landing refuses a PR whose commits changed since. */
  recorded: (pr: number) => string[] | null;
  /** The PR's own commits now (`ownCommits`' picks), to compare with what was recorded. */
  currentPicks: (pr: number) => string[];
  /** Whether a branch is the queue's own, to rebuild and force-push (default `OWN_BRANCH`). Any other
   * branch (another author's PR in Handoff) is never rewritten: see `land`. */
  own?: (branch: string) => boolean;
}

/**
 * Each PR's tested commits, filled in from the batch (#2427): `land PR=TOP` once stopped with "conflict
 * re-applying" when a PR's lower commits were left out. The batch's commits (`base..tested`, in order) are
 * each the PR's whose recorded picks hold its patch id (`recorded`) or whose origins hold its `commitKey`
 * (`keysOf`, `range --record`'s; a hand-resolved pick keeps its key, not its patch id); a commit of neither,
 * a fixup, is the PR's whose commit it sits on. A PR's list as given is checked against that: the same,
 * or its last commit alone (`PR=TOP`), lands the filled-in list, said in `notes`; a PR none of whose
 * commits is recognised lands as given; any other difference is an `error`, and nothing lands (lane 1's
 * ask: never pick silently). `--as-given` skips this.
 */
export function fillPlan(run: Runner, cwd: string, base: string, tested: string, plan: [number, string[]][],
  recorded: (pr: number) => string[] | null, keysOf: (pr: number) => Set<string> | null): { plan: [number, string[]][]; notes: string[]; error: string | null } {
  const batch = git(run, cwd, "rev-list", "--reverse", "--no-merges", `${base}..${tested}`).split("\n").filter(Boolean);
  const owner = new Map<string, number>();
  const pids = new Map(plan.map(([n]) => [n, new Set(recorded(n) ?? [])]));
  const keys = new Map(plan.map(([n]) => [n, keysOf(n) ?? new Set<string>()]));
  const seg = new Map<number, string[]>();
  let current: number | undefined;
  for (const c of batch) {
    const pid = patchId(run, cwd, c), key = commitKey(run, cwd, c);
    const n = plan.map(([n]) => n).find(n => pids.get(n)!.has(pid) || keys.get(n)!.has(key));
    if (n !== undefined) current = n;
    if (current === undefined) return { plan, notes: [], error: `${c.slice(0, 10)} (${git(run, cwd, "log", "-1", "--format=%s", c)}) comes before any PR's commits` };
    owner.set(c, current);
    seg.set(current, [...(seg.get(current) ?? []), c]);
  }
  const full = (g: string) => batch.find(c => c.startsWith(g)) ?? (() => { try { return git(run, cwd, "rev-parse", g); } catch { return g; } })();
  const notes: string[] = [], out: [number, string[]][] = [];
  const short = (cs: string[]) => cs.map(c => c.slice(0, 10)).join(",");
  for (const [n, given] of plan) {
    const g = given.map(full);
    const stray = g.filter(c => !batch.includes(c));
    if (stray.length > 0) return { plan, notes, error: `#${n}: ${short(stray)} isn't in the batch (${base}..${tested.slice(0, 10)})` };
    const theirs = g.filter(c => owner.get(c) !== n);
    const inferred = seg.get(n) ?? [];
    if (inferred.length === 0) { notes.push(`#${n}: none of its recorded picks is in the batch: as given, ${short(g)}`); out.push([n, g]); continue; }
    if (theirs.length > 0) return { plan, notes, error: `#${n}: ${theirs.map(c => `${c.slice(0, 10)} is #${owner.get(c)}'s`).join(", ")}` };
    if (g.join() === inferred.join()) { out.push([n, g]); continue; }
    if (g.length === 1 && g[0] === inferred[inferred.length - 1]) {
      notes.push(`#${n}=${short(inferred)}: its ${inferred.length} commit(s) in the batch, up to the one given`);
      out.push([n, inferred]); continue;
    }
    return { plan, notes, error: `#${n}: given ${short(g)}, but the batch holds ${short(inferred)} as its: give that, its last alone, or --as-given` };
  }
  return { plan: out, notes, error: null };
}

/** The branches the maintainer allowed the queue to force-push (2026-12-25): this session's own. */
export const OWN_BRANCH = /^crutcher\/a469d9\//;

function subjectOf(run: Runner, w: string, c: string): string {
  return run(["git", "log", "-1", "--format=%s", c], w).stdout.trim();
}

/** Whether `picks`, cherry-picked onto the parent of `tested`'s first commit, end at `tested`'s last tree. */
export function replaysTo(run: Runner, w: string, picks: string[], tested: string[]): boolean {
  if (picks.length === 0 || tested.length === 0) return false;
  git(run, w, "checkout", "-q", "--detach", `${tested[0]}~1`);
  for (const c of picks) {
    if (run(["git", "cherry-pick", c], w).status !== 0) { run(["git", "cherry-pick", "--abort"], w); return false; }
  }
  return git(run, w, "rev-parse", "HEAD^{tree}") === git(run, w, "rev-parse", `${tested[tested.length - 1]}^{tree}`);
}

/** Rebuild a branch from the tested commits on `onto`, force-push it, and give the new head. */
function rebuild(env: LandEnv, branch: string, shas: string[], onto: string): string {
  const { run, worktree: w } = env;
  git(run, w, "checkout", "-q", "--detach", onto);
  for (const c of shas) {
    if (run(["git", "cherry-pick", c], w).status !== 0) {
      run(["git", "cherry-pick", "--abort"], w);
      throw new Error(`conflict re-applying ${c} for ${branch}`);
    }
  }
  const head = git(run, w, "rev-parse", "HEAD");
  git(run, w, "push", "-q", "-f", "origin", `HEAD:refs/heads/${branch}`);
  return head;
}

/**
 * Land a tested batch: `plan` is each PR with its tested commits, in tested order. Before anything is
 * pushed, each PR's own commits must still be the ones recorded at assembly (by patch id). Then each group
 * lands (`groups`): a stack by `gh stack merge`, falling back to REST for what it leaves; a PR alone by
 * REST, readied if a draft, retargeted to main, unstacked first if GitHub refuses a stacked PR. Stacks
 * unstacked on the way are re-linked from their open rest. At the end main's tree must equal `tested`.
 * Returns whether it did.
 *
 * Another author's branch (not `env.own`) is never force-pushed (the coordinator, 2026-12-25). Its PR
 * lands alone by REST, as it stands: the batch's fixups for it (the tested commits past its recorded
 * picks) are cherry-picked onto its head and pushed as a fast-forward, the squash is pinned to that head,
 * and main's tree must then equal its last tested commit, or landing stops there. Put such PRs last in
 * the batch, after the queue's own, so each one's tested commit is main's tree after it. A linked stack
 * of such PRs, with no fixups, lands by `gh stack merge` as it stands (REST refuses a stacked PR); one
 * mixing in our layers or fixups is refused before anything is pushed.
 */
export function land(env: LandEnv, tested: string, plan: [number, string[]][]): boolean {
  const { run, worktree: w, hub, log } = env;
  const pid = (c: string) => patchId(run, w, c);
  const below = new Set<string>();
  const heads = new Map<number, string>();
  for (const [n, tested] of plan) {
    const info = hub.pr(n);
    if (info.state !== "open") { log(`#${n} is ${info.merged ? "merged" : info.state}: stop`); return false; }
    heads.set(n, info.head);
    const rec = env.recorded(n);
    if (rec === null) { log(`#${n}: no picks recorded at assembly: stop`); return false; }
    // A layer below in this plan whose branch an earlier, stopped landing rebuilt leaves its old commit
    // among this layer's own (B41: #1723 rebuilt, then #1787 counted #1723's old commit as its own): a
    // commit with the subject of a lower layer's tested one is that layer's, not this one's.
    const picks = env.currentPicks(n).filter(c => !below.has(subjectOf(run, w, c)));
    for (const t of tested) below.add(subjectOf(run, w, t));
    const now = picks.map(pid);
    if (now.join() === rec.join()) continue;
    // Its owner rebased it, or changed it. A rebase that resolved its conflicts as the batch did (B32's
    // #1861, rebased onto the difftest split) gives the tested tree again when its commits are replayed
    // where the tested ones were picked; anything else stops. Only for a PR the batch added nothing to:
    // a fixup of the batch's own isn't among the PR's commits.
    if (tested.length === rec.length && replaysTo(run, w, picks, tested)) {
      log(`  #${n} was rebased since assembly; its commits replayed give the tested tree: going on`);
      continue;
    }
    log(`#${n} changed since it was assembled: stop; assemble and test it again`);
    return false;
  }
  const relink: number[][] = [];
  const unstackHolding = (n: number) => {
    for (const s of hub.stacks()) {
      if (!s.prs.some(p => p.number === n)) continue;
      hub.unstack(s.number);
      relink.push(s.prs.filter(p => p.state === "open" && p.number !== n).map(p => p.number));
      log(`  unstacked #${s.number}; its open rest is re-linked at the end`);
      env.sleep(3000);
    }
  };
  const own = env.own ?? ((b: string) => OWN_BRANCH.test(b));
  const rest = (n: number, shas: string[]): boolean => {
    git(run, w, "fetch", "-q", "origin");
    const info = hub.pr(n);
    let pin: string | undefined;
    if (own(info.head)) rebuild(env, info.head, shas, "origin/main");
    else {
      git(run, w, "fetch", "-q", "origin", info.head);
      git(run, w, "checkout", "-q", "--detach", "FETCH_HEAD");
      for (const c of shas.slice(env.recorded(n)?.length ?? shas.length)) {
        if (run(["git", "cherry-pick", c], w).status !== 0) {
          run(["git", "cherry-pick", "--abort"], w);
          log(`  #${n}: the batch's fixup ${c.slice(0, 10)} doesn't apply on its head: stop`); return false;
        }
        log(`  #${n}: fixup ${c.slice(0, 10)} pushed onto its head, a fast-forward`);
      }
      pin = git(run, w, "rev-parse", "HEAD");
      git(run, w, "push", "-q", "origin", `HEAD:refs/heads/${info.head}`);
    }
    if (info.draft) hub.ready(n);
    if (hub.pr(n).base !== "main") {
      const r = hub.retarget(n, "main");
      if (!r.ok) { log(`  #${n}: retarget refused (${r.message.slice(0, 100)}); unstacking`); unstackHolding(n); hub.retarget(n, "main"); }
    }
    for (let attempt = 0; attempt < 6; attempt++) {
      env.sleep(6000);
      const r = hub.squash(n, `${info.title} (#${n})`, pin);
      if (r.ok) {
        log(`  #${n}: ${r.message}`);
        git(run, w, "fetch", "-q", "origin");
        if (pin === undefined) return true;
        const diff = git(run, w, "diff", "--stat", shas[shas.length - 1]!, "origin/main");
        if (diff === "") return true;
        log(`  #${n}: main's tree after it isn't its tested commit's: stop\n${diff}`); return false;
      }
      if (/stacked/i.test(r.message)) {
        if (!hub.stacks().some(st => st.prs.some(p => p.number === n))) { log(`  #${n}: refused as stacked, and no open stack holds it: ${r.message.slice(0, 160)}`); return false; }
        unstackHolding(n); continue;
      }
      if (/Base branch was modified|not mergeable|405/i.test(r.message)) { log(`  #${n}: ${r.message.slice(0, 120)}; retrying`); continue; }
      log(`  #${n}: MERGE FAILED: ${r.message.slice(0, 300)}`);
      return false;
    }
    log(`  #${n}: MERGE FAILED: six tries refused`);
    return false;
  };
  let ok = true;
  for (const g of groups(plan, hub.stacks())) {
    if (!ok) break;
    if (g.kind === "stack" && g.items.some(([n]) => !own(heads.get(n)!))) {
      // Not rebuilt, so only as it stands: every layer another author's, none with a fixup of the batch's
      // (REST refuses a stacked PR, and B53's napes stack #1179 → #1181 merged this way).
      const asIs = g.items.every(([n, shas]) => !own(heads.get(n)!) && shas.length === (env.recorded(n)?.length ?? -1));
      if (!asIs) { log(`stack #${g.stack} holds another author's branch, which landing never rewrites, and our layers or fixups: stop`); ok = false; continue; }
      log(`stack #${g.stack}: ${g.items.map(i => i[0]).join(", ")}, another author's, by gh stack merge as they stand`);
      for (const [n] of g.items) if (hub.pr(n).draft) hub.ready(n);
      log("  " + hub.stackMerge(g.items[g.items.length - 1]![0]).split("\n").slice(-2).join("\n  "));
      env.sleep(5000);
      git(run, w, "fetch", "-q", "origin");
      const last = g.items[g.items.length - 1]![1];
      const diff = git(run, w, "diff", "--stat", last[last.length - 1]!, "origin/main");
      if (g.items.some(([n]) => !hub.pr(n).merged) || diff !== "") { log(`  stack #${g.stack}: not all merged, or main's tree isn't the tested one after it: stop\n${diff}`); ok = false; }
    } else if (g.kind === "stack") {
      log(`stack #${g.stack}: ${g.items.map(i => i[0]).join(", ")} by gh stack merge`);
      git(run, w, "fetch", "-q", "origin");
      let onto = "origin/main";
      for (const [n, shas] of g.items) {
        const info = hub.pr(n);
        if (info.draft) hub.ready(n);
        onto = rebuild(env, info.head, shas, onto);
      }
      // GitHub recomputes each rebuilt layer's mergeability a while after the push; a stack merge asked
      // before that refuses the stack as conflicting (batch B27's #1832). Wait until every layer is
      // known mergeable, two minutes at most; past that the merge is tried anyway, and REST picks up.
      for (let t = 0; t < 12; t++) {
        env.sleep(10000);
        if (g.items.every(([n]) => hub.pr(n).mergeable === true)) break;
      }
      log("  " + hub.stackMerge(g.items[g.items.length - 1]![0]).split("\n").slice(-2).join("\n  "));
      env.sleep(5000);
      for (const [n, shas] of g.items) if (!hub.pr(n).merged) { log(`  #${n} left by the stack merge: REST`); ok = ok && rest(n, shas); }
    } else {
      const [n, shas] = g.items[0]!;
      log(`#${n}: REST`);
      ok = rest(n, shas);
    }
  }
  for (const r of relink) {
    const open = r.filter(n => hub.pr(n).state === "open");
    if (open.length >= 2) { log(`re-linking ${open.join(", ")}`); hub.link(open); }
  }
  git(run, w, "fetch", "-q", "origin");
  const diff = git(run, w, "diff", "--stat", tested, "origin/main");
  if (ok && diff === "") { log(`MERGE OK: origin/main's tree equals ${tested.slice(0, 10)}`); return true; }
  log(`MERGE FAIL: ${ok ? "" : "a merge failed; "}diff against the tested head:\n${diff}`);
  return false;
}

/** Whether a batch (BASE..TESTED) changes the reference Julia, `tools/reference_julia`: then the
 * inventory's export, which isn't a presubmit artifact, has to be measured again (#3292). */
export function changesReference(run: Runner, cwd: string, base: string, tested: string): boolean {
  return git(run, cwd, "diff", "--name-only", base, tested, "--", "tools/reference_julia") !== "";
}

// ---- Batch holds (#2330)

/**
 * The label on a PR that a merge lane holds in a batch, from `range --record` until `land` merges it or
 * `unhold` bounces it. Its commits are the tested ones, landed as they are: a force-push to its branch
 * puts the tested tree at risk (twice on 2026-12-26: #2314, then #2306 and #2317, in B59), and
 * `push.ts` refuses one.
 */
export const IN_BATCH = "in-batch";

/** The comment `hold` posts on a PR, naming the lane to ask. */
export const holdComment = (lane: string) =>
  `**In batch** of merge lane \`${lane}\`: its commits are tested as they are, and land as they are. ` +
  `Don't push to its branch until it lands or the lane takes it out (the \`${IN_BATCH}\` label goes); ask the lane.`;

/** Make sure the repository has the `in-batch` label, with its description. */
export function ensureBatchLabel(run: Runner, cwd: string, repo: string): void {
  if (run(["gh", "api", `repos/${repo}/labels/${IN_BATCH}`], cwd).status === 0) return;
  run(["gh", "api", "-X", "POST", `repos/${repo}/labels`, "-f", `name=${IN_BATCH}`, "-f", "color=b60205",
    "-f", "description=A merge lane holds it in a batch: don't push to its branch (tools/typescript/src/push.ts refuses a force-push)"], cwd);
}

/**
 * Put the `in-batch` label on a PR and say which lane holds it (`on`), or take the label off. Taking off
 * a label the PR doesn't carry is no error. Returns what failed, or null.
 */
export function hold(run: Runner, cwd: string, repo: string, pr: number, on: boolean, lane = "the coordinator's"): string | null {
  if (!on) {
    const r = run(["gh", "api", "-X", "DELETE", `repos/${repo}/issues/${pr}/labels/${IN_BATCH}`], cwd);
    return r.status === 0 || /Label does not exist|404/.test(r.stderr + r.stdout) ? null : `#${pr}: ${(r.stderr + r.stdout).trim()}`;
  }
  const r = run(["gh", "api", "-X", "POST", `repos/${repo}/issues/${pr}/labels`, "-f", `labels[]=${IN_BATCH}`], cwd);
  if (r.status !== 0) return `#${pr}: ${(r.stderr + r.stdout).trim()}`;
  const c = run(["gh", "api", "-X", "POST", `repos/${repo}/issues/${pr}/comments`, "-f", `body=${holdComment(lane)}`], cwd);
  return c.status === 0 ? null : `#${pr}: labelled, but the comment failed: ${(c.stderr + c.stdout).trim()}`;
}

/** Whether `git push ARGS` may rewrite a branch: a force flag (`-f`, in a cluster too, `--force`,
 * `--force-with-lease`, `--mirror`, `--delete`/`-d`), or a refspec with a leading `+` or an empty source. */
export function isForcePush(args: string[]): boolean {
  return args.some(a => a === "--force" || a.startsWith("--force-with-lease") || a === "--mirror" || a === "--delete"
    || /^-[a-zA-Z]*[fd][a-zA-Z]*$/.test(a))
    || pushPositionals(args).slice(1).some(s => s.startsWith("+") || s.startsWith(":"));
}

/** The options of `git push` that take their value as the next word. */
const VALUE_OPTIONS = new Set(["-o", "--push-option", "--repo", "--receive-pack", "--exec"]);

function pushPositionals(args: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (VALUE_OPTIONS.has(args[i]!)) { i++; continue; }
    if (!args[i]!.startsWith("-")) out.push(args[i]!);
  }
  return out;
}

/** The branches `git push ARGS` updates: each refspec's destination (`refs/heads/` dropped; `HEAD` is the
 * current branch), or with no refspec, the current branch. */
export function pushedBranches(args: string[], current: string | null): string[] {
  const specs = pushPositionals(args).slice(1);
  if (specs.length === 0) return current ? [current] : [];
  const out = specs.map(s => {
    const spec = s.replace(/^\+/, "");
    const dst = (spec.includes(":") ? spec.slice(spec.indexOf(":") + 1) : spec).replace(/^refs\/heads\//, "");
    return dst === "HEAD" ? current : dst;
  });
  return [...new Set(out.filter((b): b is string => !!b))];
}

/** The branches a pre-push hook's input rewrites: a deletion, or an update whose old remote commit isn't
 * an ancestor of the new one. Each line is `<local ref> <local sha> <remote ref> <remote sha>`. */
export function hookRewrites(input: string, isAncestor: (older: string, newer: string) => boolean): string[] {
  const zero = /^0+$/;
  const out: string[] = [];
  for (const line of input.split("\n")) {
    const [, local, ref, remote] = line.trim().split(/\s+/);
    if (!ref || !local || !remote || !ref.startsWith("refs/heads/") || zero.test(remote)) continue;
    if (zero.test(local) || !isAncestor(remote, local)) out.push(ref.slice("refs/heads/".length));
  }
  return out;
}

/** An open PR, as the push guard reads it. */
export interface OpenPr { number: number; url: string; labels: string[] }

/** Why a rewrite of `branches` is refused (`prsOf` gives each branch's open PRs), one line a held PR; empty
 * if none is held. */
export function heldBranches(branches: string[], prsOf: (branch: string) => OpenPr[]): string[] {
  return branches.flatMap(b => prsOf(b).filter(p => p.labels.includes(IN_BATCH)).map(p =>
    `${b}: #${p.number} (${p.url}) is in a merge batch (label \`${IN_BATCH}\`): a lane has tested its commits and lands them as they are. ` +
    `Ask the lane its last **In batch** comment names, or wait until it lands or leaves the batch.`));
}

/** Where a batch's coverage map of Julia's tests goes in the tree (#3236). */
export const COVERAGE_FILE = "docs/design/julia-tests-coverage.json";

/**
 * Commits a batch's coverage map (#3236), `map` (its presubmit's `build/julia_tests/coverage.json`), onto
 * the tested head `tested`, which `cwd` must have checked out: the map at `COVERAGE_FILE`, in a commit of
 * its own that changes nothing else, a fixup on the top PR that `land` fills in (`fillPlan`). It returns the
 * head to land, `tested` itself when the map is unchanged, or the reason it can't.
 */
export function commitCoverage(run: Runner, cwd: string, tested: string, map: string, name: string): { head: string; changed: boolean } | { error: string } {
  const head = git(run, cwd, "rev-parse", "HEAD");
  if (head !== git(run, cwd, "rev-parse", tested)) return { error: `HEAD is ${head.slice(0, 10)}, not the tested ${tested.slice(0, 10)}: check out the batch` };
  if (git(run, cwd, "status", "--porcelain", "--untracked-files=no") !== "") return { error: "the tree has uncommitted changes" };
  const dest = join(cwd, COVERAGE_FILE);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, readFileSync(map));
  if (git(run, cwd, "status", "--porcelain", "--", COVERAGE_FILE) === "") return { head, changed: false };
  git(run, cwd, "add", COVERAGE_FILE);
  const msg = `docs: Julia's tests' coverage map, from batch ${name}'s presubmit (#3236)\n\nGenerated: the full presubmit's \`julia_tests.ts check --all\` on ${head.slice(0, 10)}, through\n\`julia_tests.ts coverage\`; committed by \`merge_queue.ts coverage ${name}\`.\n`;
  git(run, cwd, "commit", "-q", "-m", msg);
  return { head: git(run, cwd, "rev-parse", "HEAD"), changed: true };
}
