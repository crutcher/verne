#!/usr/bin/env bun
/**
 * Moves a layer, or a stack of layers, onto a new base in one call, and says only what needs a person
 * (#3448). On 2026-12-27/28 a rebase took about 18 turns from `git rebase` to the push (25 with a
 * conflict, 15 without), 12 turns per handed-off layer: list the conflicts, read each hunk, resolve,
 * `rebase --continue`, check the state, rebuild, push. Every turn re-reads the whole context.
 *
 *     bun tools/typescript/src/restack.ts [--onto BASE] [--from REV] [--check "RULESET ARGS"]... [--push] [TOP]
 *     bun tools/typescript/src/restack.ts --continue [--check ...] [--push]   after resolving what it printed
 *     bun tools/typescript/src/restack.ts --abort
 *
 * It fetches origin, then rebases TOP (the current branch by default) onto BASE (`origin/main` by
 * default) with `--update-refs`, so every local branch inside the range (the lower layers of a stack)
 * moves with it. The commits replayed are those after `--from`. Without `--from` they are those after the
 * last commit whose subject landed on BASE as a squash merge (`subject (#N)`): a lower layer that landed
 * is skipped even though its squashed commit has another patch id. Without such a commit, those after the
 * merge base, as plain `git rebase BASE`.
 *
 * Conflicts: rerere replays resolutions git has seen before, and files marked `merge=rows` in
 * `.gitattributes` are resolved where both sides only added rows, or table rows merge one by one (`rowmerge.ts`). Each conflict left is
 * printed as its three sides (upstream, the base before, your commit), capped at `--lines` (12) each,
 * with the PRs on BASE that changed the file (for the cross-conflict spill). Edit only those hunks, then
 * `restack.ts --continue`, which refuses while a conflict marker remains.
 *
 * When the rebase is done it prints a line per branch moved, runs each `--check` as `judge.ts RULESET
 * ARGS` (only violations are printed), and with `--push`, when every check holds, force-pushes the moved
 * branches with a lease, refusing any whose PR a merge lane holds (`in-batch`, as `push.ts`). The options
 * given at the start are kept in the rebase's git dir for `--continue`.
 *
 * Output ends with one line: `restack: TOP onto BASE@SHA | moved: … | checks: … | pushed: …`. Exits 0
 * when done, 1 on a conflict left, a check's violation or a refused push, 2 on a usage or git error.
 * Tests: `restack.test.ts`.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnRunner, type Runner } from "../lib/merge_queue.ts";
import { refusals } from "./push.ts";
import { resolveMarkers } from "./rowmerge.ts";

const USAGE = `usage: restack.ts [--onto BASE] [--from REV] [--check "RULESET ARGS"]... [--push] [--lines N] [--no-fetch] [TOP]
       restack.ts --continue [--check ...] [--push]
       restack.ts --abort`;

/** What `--continue` needs to finish a rebase this started. */
export type State = { top: string; base: string; baseSha: string; moved: Record<string, string>; checks: string[]; push: boolean; lines: number; skipped: number };

export type Env = { run: Runner; cwd: string; out: (s: string) => void; judge: (argv: string[], out: (s: string) => void) => Promise<number> };

const MARK = /^(<{7}|\|{7}|={7}|>{7})( |$)/;

function sh(e: Env, ...args: string[]): { ok: boolean; out: string } {
  const r = e.run(["git", ...args], e.cwd);
  return { ok: r.status === 0, out: (r.stdout + (r.status === 0 ? "" : r.stderr)).trim() };
}

function must(e: Env, ...args: string[]): string {
  const r = sh(e, ...args);
  if (!r.ok) throw new Error(`git ${args.join(" ")}: ${r.out}`);
  return r.out;
}

const short = (s: string) => s.slice(0, 9);
const stripPr = (s: string) => s.replace(/\s*\(#\d+\)\s*$/, "").trim();

/**
 * The commit to replay after: the last commit of merge-base..TOP whose subject landed on BASE (a squash
 * merge's `subject (#N)`), else the merge base. `skipped` counts the commits up to it.
 */
export function landedCut(e: Env, base: string, top: string): { from: string; skipped: number; mb: string } {
  const mb = must(e, "merge-base", base, top);
  const landed = new Set(must(e, "log", "--format=%s", `${mb}..${base}`).split("\n").filter(Boolean).map(stripPr));
  const mine = must(e, "log", "--reverse", "--format=%H %s", `${mb}..${top}`).split("\n").filter(Boolean);
  let cut = -1;
  mine.forEach((l, i) => { if (landed.has(stripPr(l.slice(41)))) cut = i; });
  return cut < 0 ? { from: mb, skipped: 0, mb } : { from: mine[cut]!.slice(0, 40), skipped: cut + 1, mb };
}

/** Each conflict in `text` as its three sides, each capped at `cap` lines. */
export function hunks(text: string, cap: number): string[] {
  const lines = text.split("\n");
  const out: string[] = [];
  const clip = (xs: string[]) => [...xs.slice(0, cap).map((l) => `      ${l}`), ...(xs.length > cap ? [`      … ${xs.length - cap} more`] : [])];
  for (let i = 0; i < lines.length; i++) {
    if (!/^<{7}( |$)/.test(lines[i]!)) continue;
    const sides: string[][] = [[], [], []];
    let side = 0;
    let j = i + 1;
    for (; j < lines.length && !/^>{7}( |$)/.test(lines[j]!); j++) {
      const l = lines[j]!;
      if (/^\|{7}( |$)/.test(l)) side = 1;
      else if (/^={7}$/.test(l)) side = 2;
      else sides[side]!.push(l);
    }
    out.push(`  @${i + 1}-${j + 1}`, "    upstream:", ...clip(sides[0]!), "    base:", ...clip(sides[1]!), "    yours:", ...clip(sides[2]!));
    i = j;
  }
  return out;
}

/** A path in the checkout's git dir. Absolute, as git gives it: in a linked worktree (every pool
 * worktree) a relative `--git-path` is absolute already, and joining it to the cwd made a path that
 * doesn't exist (ENOENT, 2026-12-29). */
function gitDir(e: Env, name: string): string {
  return must(e, "rev-parse", "--path-format=absolute", "--git-path", name);
}

function rebasing(e: Env): boolean {
  return existsSync(gitDir(e, "rebase-merge")) || existsSync(gitDir(e, "rebase-apply"));
}

/** Resolves what rowmerge can, prints the rest; true when no conflict is left. */
function conflicts(e: Env, st: State): boolean {
  const files = must(e, "diff", "--name-only", "--diff-filter=U").split("\n").filter(Boolean);
  const left: string[] = [];
  for (const f of files) {
    const p = join(e.cwd, f);
    const text = existsSync(p) ? readFileSync(p, "utf8") : "";
    if (/merge: rows$/.test(must(e, "check-attr", "merge", "--", f)) && text) {
      const r = resolveMarkers(text);
      if (r.left === 0 && r.resolved > 0) {
        for (const note of r.notes) e.out(`restack: ${f}: ${note}\n`);
        writeFileSync(p, r.text); must(e, "add", "--", f); continue;
      }
    }
    if (!text.split("\n").some((l) => MARK.test(l))) { left.push(`${f}: no markers (deleted or binary on one side): resolve with git add or git rm`); continue; }
    const prs = [...new Set(must(e, "log", "--format=%s", st.baseSha, "--not", "ORIG_HEAD", "--", f).match(/\(#\d+\)/g) ?? [])].map((s) => s.slice(1, -1));
    left.push(`${f}${prs.length ? ` (upstream: ${prs.slice(0, 5).join(" ")})` : ""}`, ...hunks(text, st.lines));
  }
  if (!left.length) return true;
  const at = sh(e, "log", "-1", "--format=%h %s", "REBASE_HEAD");
  e.out(`restack: conflict applying ${at.ok ? at.out : "a commit"}\n${left.join("\n")}\n`);
  e.out("next: edit only those hunks, then restack.ts --continue (or --abort); log the time: spill.ts add --kind cross-conflict --issues '#yours #theirs'\n");
  return false;
}

/** Continues the rebase until it is done (true) or stops on a conflict (false). */
function drive(e: Env, st: State, first: { ok: boolean; out: string }): boolean | "error" {
  let r = first;
  for (let i = 0; i < 500; i++) {
    if (r.ok && !rebasing(e)) return true;
    if (!rebasing(e)) { e.out(`restack: git failed: ${r.out.split("\n").slice(-5).join("\n")}\n`); return "error"; }
    if (!conflicts(e, st)) return false;
    r = sh(e, "-c", "core.editor=true", "rebase", "--continue");
  }
  return "error";
}

async function finish(e: Env, st: State): Promise<number> {
  const moved: string[] = [];
  for (const [b, old] of Object.entries(st.moved)) {
    const now = sh(e, "rev-parse", `refs/heads/${b}`).out;
    if (now !== old) { moved.push(b); e.out(`  ${b} ${short(old)} → ${short(now)}\n`); }
  }
  rmSync(gitDir(e, "restack.json"), { force: true });
  let checks = "none";
  let code = 0;
  if (st.checks.length) {
    const bad: string[] = [];
    for (const c of st.checks) {
      const argv = c.split(/\s+/).filter(Boolean);
      if ((await e.judge(argv, e.out)) !== 0) bad.push(argv[0]!);
    }
    checks = bad.length ? `fail(${bad.join(",")})` : "pass";
    if (bad.length) code = 1;
  }
  let pushed = st.push ? "held back (checks)" : "no";
  if (st.push && code === 0 && moved.length) {
    const no = refusals(e.run, e.cwd, moved);
    if (no.length) { for (const l of no) e.out(`push refused: ${l}\n`); pushed = "refused"; code = 1; }
    else {
      const p = sh(e, "push", "-q", "--force-with-lease", "origin", ...moved.map((b) => `${b}:${b}`));
      pushed = p.ok ? moved.join(" ") : `failed: ${p.out.split("\n").slice(-2).join(" ")}`;
      if (!p.ok) code = 1;
    }
  }
  e.out(`restack: ${st.top} onto ${st.base}@${short(st.baseSha)} | moved: ${moved.join(" ") || "nothing"}${st.skipped ? ` | skipped landed: ${st.skipped}` : ""} | checks: ${checks} | pushed: ${pushed}\n`);
  return code;
}

export async function main(argv: string[], e: Env): Promise<number> {
  const opt = (flag: string): string | undefined => {
    const i = argv.indexOf(flag);
    if (i < 0) return undefined;
    const v = argv[i + 1];
    argv = [...argv.slice(0, i), ...argv.slice(i + 2)];
    return v;
  };
  const checks: string[] = [];
  for (let c = opt("--check"); c !== undefined; c = opt("--check")) checks.push(c);
  const flag = (f: string) => { const had = argv.includes(f); argv = argv.filter((a) => a !== f); return had; };
  const push = flag("--push"), cont = flag("--continue"), abort = flag("--abort"), noFetch = flag("--no-fetch");
  const onto = opt("--onto"), from = opt("--from"), lines = Number(opt("--lines") ?? 12);
  if (argv.some((a) => a.startsWith("-")) || argv.length > 1 || !Number.isFinite(lines)) { e.out(`${USAGE}\n`); return 2; }
  try {
    const statePath = gitDir(e, "restack.json");
    if (abort) {
      if (rebasing(e)) must(e, "rebase", "--abort");
      rmSync(statePath, { force: true });
      e.out("restack: aborted\n");
      return 0;
    }
    if (cont) {
      if (!existsSync(statePath)) { e.out("restack: nothing to continue (no restack in progress)\n"); return 2; }
      const st = JSON.parse(readFileSync(statePath, "utf8")) as State;
      st.checks.push(...checks);
      st.push ||= push;
      writeFileSync(statePath, JSON.stringify(st));
      if (rebasing(e)) {
        const files = must(e, "diff", "--name-only", "--diff-filter=U").split("\n").filter(Boolean);
        const marked = files.flatMap((f) => {
          const p = join(e.cwd, f);
          return existsSync(p) ? readFileSync(p, "utf8").split("\n").flatMap((l, i) => (MARK.test(l) ? [`${f}:${i + 1}`] : [])) : [];
        });
        if (marked.length) { e.out(`restack: conflict markers remain: ${marked.slice(0, 10).join(" ")}\n`); return 1; }
        if (files.length) must(e, "add", "--", ...files);
        const r = drive(e, st, sh(e, "-c", "core.editor=true", "rebase", "--continue"));
        if (r !== true) return r === false ? 1 : 2;
      }
      return await finish(e, st);
    }
    if (rebasing(e)) { e.out("restack: a rebase is already in progress: restack.ts --continue or --abort\n"); return 2; }
    const dirty = must(e, "status", "--porcelain", "--untracked-files=no");
    if (dirty) { e.out(`restack: uncommitted changes; commit or stash them first:\n${dirty.split("\n").slice(0, 5).join("\n")}\n`); return 1; }
    const top = argv[0] ?? must(e, "symbolic-ref", "--short", "HEAD");
    const base = onto ?? "origin/main";
    if (!noFetch) sh(e, "fetch", "-q", "origin");
    const baseSha = must(e, "rev-parse", "--verify", `${base}^{commit}`);
    const cut = from ? { from: must(e, "rev-parse", "--verify", `${from}^{commit}`), skipped: 0 } : landedCut(e, base, top);
    const inRange = new Set(must(e, "rev-list", `${cut.from}..${top}`).split("\n").filter(Boolean));
    const moved: Record<string, string> = {};
    for (const l of must(e, "for-each-ref", "--format=%(refname:short) %(objectname)", "refs/heads").split("\n")) {
      const [b, sha] = l.split(" ");
      if (b && sha && (inRange.has(sha) || b === top)) moved[b] = sha;
    }
    const st: State = { top, base, baseSha, moved, checks, push, lines, skipped: cut.skipped };
    if (cut.from === baseSha) { e.out(`restack: ${top} is already on ${base}\n`); return await finish(e, st); }
    writeFileSync(statePath, JSON.stringify(st));
    const r = drive(e, st, sh(e, "-c", "merge.conflictstyle=zdiff3", "-c", "rerere.enabled=true", "-c", "rerere.autoupdate=true", "-c", "core.editor=true",
      "rebase", "--update-refs", "--onto", baseSha, cut.from, top));
    if (r !== true) { if (r === "error") rmSync(statePath, { force: true }); return r === false ? 1 : 2; }
    return await finish(e, st);
  } catch (err) {
    e.out(`restack: ${(err as Error).message}\n`);
    return 2;
  }
}

if (import.meta.main) {
  const { main: judge } = await import("./judge.ts");
  process.exit(await main(process.argv.slice(2), { run: spawnRunner, cwd: process.cwd(), out: (s) => process.stdout.write(s), judge: (a, out) => judge(a, out) }));
}
