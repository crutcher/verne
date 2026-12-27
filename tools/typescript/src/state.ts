#!/usr/bin/env bun
/**
 * An issue's handoff state: read the newest state comment, or post one (#2818).
 *
 *     bun tools/typescript/src/state.ts N                # issue N's title and body, then its newest state comment
 *     bun tools/typescript/src/state.ts N --state-only   # the newest state comment alone
 *     bun tools/typescript/src/state.ts N --post FILE    # posts FILE (`-`: stdin) as a new state comment
 *
 * A state comment starts with the line `<!-- verne-state -->` and says, in about 25 lines or fewer, what a
 * successor needs: the open layers (PR, branch, base), the next step, the files to touch, the traps found and
 * the coordination owed (docs/META_CYCLE.md, "Handoff"). A successor reads the issue body and the newest state
 * comment, not the whole thread. `--post` adds the marker line when FILE lacks it, and warns past 30 lines.
 */
import { readFileSync } from "node:fs";
import { spawnRunner, type Runner } from "../lib/merge_queue.ts";

const REPO = "crutcher/verne";
export const MARKER = "<!-- verne-state -->";
/** A state comment longer than this many lines draws a warning: successors read it whole. */
export const LONG = 30;

export interface Issue { number: number; title: string; state: string; url: string; body: string }
export interface StateComment { url: string; at: string; by: string; body: string }

/** Whether a comment body is a state comment: its first line, past leading space, is the marker. */
export function isState(body: string): boolean {
  return body.trimStart().startsWith(MARKER);
}

/** The text to post: `text` with the marker line put first if it lacks one, and one final newline. */
export function withMarker(text: string): string {
  const t = text.trim();
  return (isState(t) ? t : `${MARKER}\n${t}`) + "\n";
}

/** The newest of `comments` that is a state comment (by creation time, then by order), or null. */
export function newestState(comments: StateComment[]): StateComment | null {
  let best: StateComment | null = null;
  for (const c of comments) if (isState(c.body) && (best === null || c.at >= best.at)) best = c;
  return best;
}

/** What `state.ts N` prints: the issue (unless `stateOnly`), then the state comment or how to do without one. */
export function render(issue: Issue | null, state: StateComment | null, n: number): string {
  const out: string[] = [];
  if (issue) out.push(`#${issue.number} ${issue.title} [${issue.state}]`, issue.url, "", issue.body.trim(), "");
  if (state) out.push(`── newest state comment, ${state.at} by ${state.by}: ${state.url}`, "", state.body.trim());
  else out.push(`── #${n} has no state comment (a comment starting with ${MARKER}); read the thread: gh issue view ${n} --comments`);
  return out.join("\n") + "\n";
}

function gh(run: Runner, args: string[], input?: string): string {
  const r = run(["gh", ...args], process.cwd(), input);
  if (r.status !== 0) throw new Error(`gh ${args.slice(0, 3).join(" ")}: ${(r.stderr + r.stdout).trim()}`);
  return r.stdout;
}

/** Issue `n`'s title, state, URL and body, by `gh`. */
export function fetchIssue(run: Runner, n: number): Issue {
  return JSON.parse(gh(run, ["issue", "view", String(n), "-R", REPO, "--json", "number,title,state,url,body"])) as Issue;
}

/** Issue `n`'s state comments, oldest first, by `gh api` (every page; only state comments are sent back). */
export function fetchStates(run: Runner, n: number): StateComment[] {
  const jq = `.[] | select(.body | test("^\\\\s*${MARKER}")) | {url: .html_url, at: .created_at, by: .user.login, body}`;
  const out = gh(run, ["api", "--paginate", `repos/${REPO}/issues/${n}/comments?per_page=100`, "--jq", jq]);
  return out.split("\n").filter(l => l.trim() !== "").map(l => JSON.parse(l) as StateComment);
}

const USAGE = "usage: state.ts N [--state-only] | state.ts N --post FILE (FILE '-' reads stdin)";

/** The command line; tests replace `run`, `read` (FILE's text) and the output streams. */
export function main(argv: string[], run: Runner = spawnRunner,
                     read: (file: string) => string = f => readFileSync(f === "-" ? 0 : f, "utf8"),
                     out: (s: string) => void = s => process.stdout.write(s),
                     err: (s: string) => void = s => process.stderr.write(s)): number {
  const n = Number(argv[0]);
  if (!Number.isInteger(n) || n <= 0) { err(`${USAGE}\n`); return 2; }
  const rest = argv.slice(1);
  try {
    if (rest[0] === "--post") {
      if (rest.length !== 2) { err(`${USAGE}\n`); return 2; }
      const body = withMarker(read(rest[1]!));
      if (body.trim() === MARKER) { err("state.ts: refused: the state comment is empty\n"); return 1; }
      const lines = body.trimEnd().split("\n").length;
      if (lines > LONG) err(`state.ts: warning: ${lines} lines; a state comment holds about 25 or fewer, since each successor reads it whole\n`);
      out(gh(run, ["issue", "comment", String(n), "-R", REPO, "--body-file", "-"], body));
      return 0;
    }
    if (rest.length > 1 || (rest.length === 1 && rest[0] !== "--state-only")) { err(`${USAGE}\n`); return 2; }
    const issue = rest[0] === "--state-only" ? null : fetchIssue(run, n);
    out(render(issue, newestState(fetchStates(run, n)), n));
    return 0;
  } catch (e) {
    err(`state.ts: ${(e as Error).message}\n`);
    return 1;
  }
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
