#!/usr/bin/env bun
/**
 * What a window of pool work cost, from the session transcripts (#1744): the tables of the
 * introspection:meta:feature audit and of the cost-point review (docs/META_CYCLE.md). Read-only: it
 * writes nothing to GitHub or the repository.
 *
 *     bun tools/typescript/src/pool_report.ts --since 2026-12-24T19:17Z [--until T]
 *         the audit's split by time, count and lines against 10:50:40; pool utilisation; tool time by
 *         class; integration; hand-off to merge; batch presubmits. Markdown, to stdout.
 *     --runs                  also a row for each agent run
 *     --json                  the same data as JSON
 *     --offline               ask GitHub nothing: no Kind from the project, no PR tables
 *     --kinds FILE            issue kinds from FILE (`gh project item-list … --format json`, or a
 *                             `{"1744": "Introspection"}` map), not from GitHub
 *     --prs FILE              merged PRs from FILE (as `--json` prints them under `allPrs`), not from GitHub
 *     --assign 'REGEX=KIND'   runs whose description matches are of KIND (Introspection, Meta or
 *                             Feature), whatever their issue says; may repeat
 *     --transcripts DIR       the transcripts (default: `~/.claude/projects/` for this clone)
 *     --pool N                the number of worktrees (default: those that a run in the window used)
 *     --fewer-than N          report the longest stretch with fewer than N agents running (default 2)
 *     --batch-logs DIR        also count as batch presubmits the presubmit logs (`*.log`) in DIR last
 *                             written in the window; may repeat
 *     --ledger FILE           set the coordinator's hand ledger (`scratch/economics/runs.tsv`) beside
 *                             the runs it recorded (#3412)
 *     --role 'REGEX=ROLE'     runs whose description matches are of ROLE (feature, rework, lane, meta,
 *                             coordinator) in the cost table; may repeat
 *
 * **Spend by source** (#3412 (d), #3448) splits each agent run's context by where it came from: the
 * brief, later messages (the coordinator's, task notifications), each class of tool result (a Bash
 * call by its class, `layer_check` and `quiet` among them; other tools by name), compaction summaries,
 * and the model's own output (its text, its tool calls' inputs by `inputClassOf`, and its thinking where the transcript
 * keeps the text). A piece's weight is its estimated tokens (4 characters a token) times the model
 * calls that read it: every call after it until the next compaction, as each call re-reads its whole
 * context, and the model's output also by the call that wrote it. Thinking may be dropped from later
 * calls' context, so its row is an upper bound. Estimates, for comparing sources and policies.
 *
 * **By policy** (#3448): a run's context-spend policy is the `policy: ID` line of its brief
 * (`policy.ts pick`'s), else its `handoff.sh --policy ID` or `VERNE_POLICY=ID`. Each policy's runs,
 * layers landed (handed off, offline), and tokens and tool calls per landed layer, with the spread of
 * the runs' own figures, so introspection can move each role's best.
 *
 * **Cost** (#3412) is by role: the tokens spent (each model call's input, cache reads and writes and
 * output, counted once per API message, though the transcript repeats its usage on a record per content
 * block) and the tool calls, in the window, against the layers handed off there (`handoff.sh`'s PR
 * arguments) and those of them merged. Per task too, in `--json`'s rows. A task notification's "tokens",
 * which the hand ledger records, are the run's last context, not its spend.
 *
 * **Time** is agent-hours: within a transcript, the gaps between records, leaving out gaps over 45
 * minutes (a wait for a person, or for a quota). A main session's own time (the coordinator) is its
 * gaps of 5 minutes or less, and counts as meta.
 *
 * **Kind** is by task, since a run lasts hours and holds many tasks. A run is cut at each message from
 * the coordinator; its brief is its first task. A task's time is shared equally among the issues its
 * message assigns (those named from the message's "Next" on, else in its first 1300 characters) that
 * have a Kind in the schedule project. A task that names none continues the task before it; a first
 * task that names none takes the first issue of the run's description or brief. A run that takes
 * Handoff, rebases or merges (the merge coordinator) is meta throughout, whatever issues its brief
 * names. Time with no Kind is listed by run, to be given one with `--assign`, which matches a run's
 * description (the whole run) or a task's message (that task).
 *
 * **Tool time** is foreground Bash calls by class, each from its call to its result. A batch presubmit
 * is a `presubmit_snapshot.sh` run whose output goes to a log (`L=FILE.log` or `> FILE.log`), found in
 * the transcripts' commands, or a log in a `--batch-logs` directory; the log says whether it passed, and
 * where it failed. A batch started some other way (a wrapper script) is seen only through `--batch-logs`.
 */
import { spawnSync } from "node:child_process";
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { ROOT } from "../lib/toolkit.ts";

export type Kind = "Introspection" | "Meta" | "Feature";
export const KINDS: Kind[] = ["Introspection", "Meta", "Feature"];
/** The budget, by time (docs/META_CYCLE.md). */
export const TARGET: Record<Kind, number> = { Introspection: 10, Meta: 50, Feature: 40 };
/** A gap longer than this, in seconds, is a wait and not work: an agent's, and a main session's. */
export const AGENT_GAP = 2700;
export const MAIN_GAP = 300;

const OWNER = "crutcher";
const PROJECT = "4";

type Span = [number, number];
export type Call = { t: number; dur: number; cls: string; dev: boolean; background: boolean; signals: string[]; command: string };
/** One task of a run: when its message came, the part of it that assigns work, and the issues named there. */
export type Task = { t: number; text: string; issues: number[] };
/** One model call's usage (an API message, counted once however many records repeat it). */
export type Usage = { t: number; input: number; output: number; cacheRead: number; cacheWrite: number };
/** What a run is, for the cost per layer (#3412): its role in the pool. */
export type Role = "coordinator" | "lane" | "rework" | "meta" | "feature";
export const ROLES: Role[] = ["feature", "rework", "lane", "meta", "coordinator"];
export type Run = {
  id: string;
  main: boolean;
  description: string;
  issues: number[];
  tasks: Task[];
  worktree: string;
  spans: Span[];
  calls: Call[];
  tools: number;
  tokens: { input: number; output: number; cacheRead: number; cacheWrite: number };
  /** Each model call's usage, and when each tool call was made, for the window's and the tasks' shares. */
  usage: Usage[];
  toolTimes: number[];
  /** The last call's context and output: what a task notification reports as the run's "tokens". */
  final: number;
  /** The PRs the run handed off (`handoff.sh`'s arguments), each with when. */
  handoffs: { t: number; pr: number }[];
  /** Its context-spend policy (#3448), or null. */
  policy: string | null;
  /** Its context by source: estimated tokens times the calls that read them (#3412 (d)). */
  sources: Record<string, number>;
  conflicts: string[];
  batchLogs: { t: number; path: string }[];
};

/** The classes of a Bash command, the first that matches. */
const CLASSES: [string, RegExp][] = [
  ["layer_check", /layer_check\.(sh|ts)/],
  ["quiet", /quiet\.(sh|ts)/],
  ["presubmit", /presubmit(_snapshot)?\.sh/],
  ["bazel", /\bbazel (build|test|run)/],
  ["difftest", /difftest\.py|mutants\.py|compare_julia|conformance/],
  ["rebase", /git (rebase|merge|cherry-pick)/],
  ["merge", /gh pr merge|gh stack merge|ship\.sh/],
  ["schedule", /schedule\.py|trajectory\.(py|ts)|handoff\.sh/],
  ["gh", /\bgh /],
  ["sleep", /^\s*sleep \d+\s*$|\bsleep \d{2,}/m],
  ["git", /\bgit /],
];
const SIGNALS: [string, RegExp][] = [
  ["rate limit", /API rate limit exceeded|secondary rate limit|was submitted too quickly|HTTP 429|rate limit exceeded/],
  ["failed build", /ERROR: Build did NOT complete successfully|FAILED: Build did NOT complete/],
  ["gate wait", /waiting for a slot/],
  ["conflict", /CONFLICT \(/],
  ["timeout", /Command timed out after/],
];
const INTEGRATION = /^Handoff|^Float|Rebase|Rework .* stack|Merge coordinator|Handoff review|^Lift /;

export function classOf(command: string): string {
  for (const [name, pattern] of CLASSES) if (pattern.test(command)) return name;
  return "other";
}

/**
 * What a tool call's input carries (#3448): for Bash, an edit (a python, perl or bun script, or `sed -i`),
 * a file written by heredoc, a commit message, issue or PR text sent with `gh`, or a plain command; for
 * Write, Edit and SendMessage, the tool; for MCP tools, `mcp`; else `other`. Edits made by script carry
 * both the old text and the new, so they weigh with the edits.
 */
export function inputClassOf(tool: string, input: Record<string, unknown>): string {
  if (["Write", "Edit", "SendMessage", "Agent"].includes(tool)) return tool;
  if (tool.startsWith("mcp__")) return "mcp";
  if (tool !== "Bash") return "other";
  const c = String(input.command ?? "");
  if (/git commit\b/.test(c) && /<<|-m |-F /.test(c)) return "commit message";
  if (/\bgh (issue|pr|api)\b/.test(c) && /<<|--body|-f body|-F /.test(c)) return "gh text";
  if (/python3?\s+(-I\s+)?-\s*<<|python3? (-I )?-c |bun -e |node -e |perl -0?p?i/.test(c)) return "edit script";
  if (/(^|[\s;&|])(cat|tee)\b[^\n]*<<|>\s*\S+\s*<<\s*['"]?\w+/.test(c)) return "heredoc write";
  if (/\bsed -i\b/.test(c)) return "sed -i";
  return "command";
}

/** A command's program, for the sources of class `other`: its first word after any `cd DIR &&` and
 *  variable assignments; a script run by bun, python or bash by its file's name. */
export function programOf(command: string): string {
  const words = command.replace(/^\s*(cd\s+\S+\s*(&&|;)\s*)+/, "").split(/\s+/).filter((w) => w && !/^\w+=/.test(w));
  const first = words[0] ?? "";
  const script = /^(bun|python3?|bash|sh|node)$/.test(first) ? words.find((w, i) => i > 0 && !w.startsWith("-")) ?? first : first;
  return script.split("/").at(-1)!.slice(0, 40) || "?";
}

/** The part of a task's message that assigns work: from its "Next", past the reply to the last report,
 *  when that comes early; else its start. */
export function assigningPart(text: string): string {
  const next = text.indexOf("Next");
  return next >= 0 && next < 700 ? text.slice(next, next + 1300) : text.slice(0, 1300);
}

/** The PRs a Bash call handed off: `handoff.sh`'s PR arguments (not `--agent`'s value), unless its output
 *  shows it refused (an exit status other than 0 or 75, the rate limit's retry, which repeats nothing). */
export function handedOff(command: string, result: string): number[] {
  const m = /handoff\.sh\s+([^;&|>\n]*)/.exec(command);
  if (!m || /Exit code (?!0\b|75\b)\d+/.test(result)) return [];
  const args = m[1]!.trim().split(/\s+/);
  const out: number[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--agent" || args[i] === "--policy") i++;
    else if (/^#?\d+$/.test(args[i]!)) out.push(Number(args[i]!.replace("#", "")));
  }
  return out;
}

/** A run's role (#3412): the main session is the coordinator; a merge lane or integration run a lane;
 *  a run whose description or brief says rework, rework; tooling, bookkeeping and planning runs meta;
 *  the rest feature. `--role 'REGEX=ROLE'` overrides it by description. */
export function roleOf(run: Run, assign: [RegExp, Role][] = []): Role {
  for (const [pattern, role] of assign) if (pattern.test(run.description)) return role;
  if (run.main) return "coordinator";
  const brief = run.tasks[0]?.text.slice(0, 600) ?? "";
  if (/merge lane|\blane [0-9]\b|merge coordinator/i.test(run.description) || INTEGRATION.test(run.description)) return "lane";
  if (/\brework\b/i.test(run.description) || /\brework\b/i.test(brief)) return "rework";
  if (/\b(tool(s|ing)?|meta|introspection|bookkeeping|planning|planner|audit|ledger|dashboard|trajectory|docs?)\b/i.test(run.description)) return "meta";
  return "feature";
}

/** Tokens a run spent: every call's input, cache reads and writes, and output. */
export const spend = (u: Usage) => u.input + u.output + u.cacheRead + u.cacheWrite;

/** A row of the coordinator's hand ledger, `scratch/economics/runs.tsv`: date, role, task, tokens (a
 *  task notification's, which is the run's last context), tool uses, wall seconds, layers handed off. */
export type LedgerRow = { date: string; role: string; task: string; tokens: number; tools: number; wall: number; layers: number };

export function readLedger(text: string): LedgerRow[] {
  return text.split("\n").filter((l) => l.trim() && !l.startsWith("#")).map((l) => {
    const [date = "", role = "", task = "", tokens = "0", tools = "0", wall = "0", layers = "0"] = l.split("\t");
    return { date, role, task, tokens: Number(tokens), tools: Number(tools), wall: Number(wall), layers: Number(layers) };
  });
}

/** Reads one transcript, a JSON record a line. A main session leaves out its agents' records. */
export class Reader {
  private times: number[] = [];
  private pending = new Map<string, { t: number; name: string; input: Record<string, unknown> }>();
  private dirs = new Map<string, number>();
  private prompt: string | null = null;
  private calls = new Map<string, Usage>();
  private toolIds = new Set<string>();
  private records = 0;
  /** The context's pieces by source (estimated tokens), and when the context was compacted. */
  private pieces: { t: number; source: string; size: number }[] = [];
  private compactions: number[] = [];
  run: Run;

  constructor(id: string, main: boolean, description: string) {
    const tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
    this.run = { id, main, description, issues: [], tasks: [], worktree: "", spans: [], calls: [], tools: 0, tokens, usage: [], toolTimes: [], final: 0, handoffs: [], policy: null, sources: {}, conflicts: [], batchLogs: [] };
  }

  line(text: string): void {
    if (!text.includes('"timestamp"')) return;
    let o: any;
    try {
      o = JSON.parse(text);
    } catch {
      return;
    }
    if (o.type !== "assistant" && o.type !== "user") return;
    if (this.run.main && o.isSidechain) return;
    const t = Date.parse(o.timestamp) / 1000;
    if (Number.isNaN(t)) return;
    this.times.push(t);
    const content = o.message?.content;
    if (o.type === "user") {
      const text = (typeof content === "string" ? content : (content ?? []).map((x: any) => x?.text ?? "").join(" ")).trim();
      const first = this.prompt === null;
      if (first) this.prompt = text;
      if (text !== "") {
        const summary = text.startsWith("This session is being continued");
        if (summary) this.compactions.push(t);
        this.pieces.push({ t, source: first ? "brief" : summary ? "compaction summary" : "messages", size: estimate(text) });
      }
      // A new task: the brief, and each later message from the coordinator. A summary of the
      // conversation so far, which quotes those messages, is not one.
      if (text !== "" && (first || /coordinator/i.test(text.slice(0, 120))) && !text.startsWith("This session is being continued")) {
        const assigning = assigningPart(text);
        this.run.tasks.push({ t, text: assigning, issues: [...new Set([...assigning.matchAll(/#(\d+)\b/g)].map((m) => Number(m[1])))] });
      }
    }
    this.records += 1;
    if (o.type === "assistant" && Array.isArray(content)) {
      for (const x of content) {
        if (x?.type === "text" && x.text) this.pieces.push({ t, source: "output: text", size: estimate(x.text) });
        else if (x?.type === "tool_use" && !this.toolIds.has(x.id)) this.pieces.push({ t, source: `output: tool input (${inputClassOf(x.name ?? "", x.input ?? {})})`, size: estimate(JSON.stringify(x.input ?? {})) });
        else if (x?.type === "thinking" && x.thinking) this.pieces.push({ t, source: "output: thinking", size: estimate(x.thinking) });
      }
    }
    if (o.type === "assistant" && o.message?.usage) {
      // One API message is written as a record per content block, each repeating the message's usage:
      // the last record's is the message's, counted once (summing every record overcounted ~1.6x).
      const u = o.message.usage;
      this.calls.set(o.message.id ?? `record ${this.records}`, {
        t, input: u.input_tokens ?? 0, output: u.output_tokens ?? 0, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0 });
    }
    if (!Array.isArray(content)) return;
    for (const x of content) {
      if (x?.type === "tool_use") {
        if (this.toolIds.has(x.id)) continue;
        this.toolIds.add(x.id);
        this.run.tools += 1;
        this.run.toolTimes.push(t);
        this.pending.set(x.id, { t, name: x.name, input: x.input ?? {} });
      } else if (x?.type === "tool_result" && this.pending.has(x.tool_use_id)) {
        const use = this.pending.get(x.tool_use_id)!;
        this.pending.delete(x.tool_use_id);
        const result = typeof x.content === "string" ? x.content : JSON.stringify(x.content);
        const command = String(use.input.command ?? "");
        const cls = classOf(command);
        const source = use.name === "Bash" ? `bash:${cls}${cls === "other" ? ` (${programOf(command)})` : ""}` : use.name.startsWith("mcp__") ? "mcp" : use.name;
        this.pieces.push({ t, source, size: estimate(result) });
        if (use.name === "Bash") this.bash(use.t, t, use.input, result);
      }
    }
  }

  private bash(t0: number, t1: number, input: Record<string, unknown>, result: string): void {
    const command = String(input.command ?? "");
    const signals = SIGNALS.filter(([, p]) => p.test(result)).map(([name]) => name);
    const cls = classOf(command);
    const dev = cls === "bazel" && /bazel run \S*\.dev\b/.test(command);
    this.run.calls.push({ t: t0, dur: t1 - t0, cls, dev, background: Boolean(input.run_in_background), signals, command: command.slice(0, 200) });
    const dir = /cd (\S*worktrees\/[\w-]+)/.exec(command);
    if (dir) this.dirs.set(basename(dir[1]!), (this.dirs.get(basename(dir[1]!)) ?? 0) + 1);
    for (const m of result.matchAll(/CONFLICT \([^)]*\): Merge conflict in (\S+)/g)) this.run.conflicts.push(m[1]!);
    const handed = handedOff(command, result);
    for (const pr of handed) if (!this.run.handoffs.some((h) => h.pr === pr)) this.run.handoffs.push({ t: t0, pr });
    // The policy of a hand-off that ran (one that only names handoff.sh, in a heredoc or a usage line, has no PRs).
    const policy = handed.length ? /handoff\.sh[^;&|\n]*--policy[ =]([\w.-]+)|(?:^|[;&]\s*)VERNE_POLICY=([\w.-]+)\s+(?:\S*\/)?handoff\.sh/m.exec(command) : null;
    if (policy && this.run.policy === null) this.run.policy = policy[1] ?? policy[2]!;
    if (/(^|[;&(|]\s*|\s)(\S*\/)?presubmit_snapshot\.sh /.test(command)) {
      const log = /\bL=(\S+\.log)\b/.exec(command) ?? /presubmit_snapshot\.sh[^;&|]*>\s*(\S+\.log)\b/.exec(command);
      if (log) this.run.batchLogs.push({ t: t0, path: log[1]! });
    }
  }

  /** The run, with its active spans: stretches of records no more than `gap` seconds apart. */
  finish(gap: number): Run {
    const ts = this.times.sort((a, b) => a - b);
    for (let i = 0; i < ts.length; i++) {
      const last = this.run.spans[this.run.spans.length - 1];
      if (last !== undefined && ts[i]! - last[1] <= gap) last[1] = ts[i]!;
      else this.run.spans.push([ts[i]!, ts[i]!]);
    }
    const named = (s: string) => [...s.matchAll(/#(\d{3,5})\b/g)].map((m) => Number(m[1]));
    this.run.issues = [...new Set([...named(this.run.description), ...named((this.prompt ?? "").slice(0, 3000))])];
    this.run.tasks.sort((a, b) => a.t - b.t);
    this.run.usage = [...this.calls.values()].sort((a, b) => a.t - b.t);
    for (const u of this.run.usage) {
      this.run.tokens.input += u.input;
      this.run.tokens.output += u.output;
      this.run.tokens.cacheRead += u.cacheRead;
      this.run.tokens.cacheWrite += u.cacheWrite;
    }
    const last = this.run.usage[this.run.usage.length - 1];
    this.run.final = last ? last.input + last.output + last.cacheRead + last.cacheWrite : 0;
    this.run.worktree = [...this.dirs.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
    const briefed = /^policy: ([\w.-]+)/m.exec(this.prompt ?? "");
    if (briefed) this.run.policy = briefed[1]!;
    this.run.sources = sourcesOf(this.pieces, this.run.usage, this.compactions);
    return this.run;
  }
}

/** A text's tokens, estimated: 4 characters a token. */
export const estimate = (text: string) => Math.ceil(text.length / 4);

/** A run's context by source: each piece's tokens times the model calls that read it (those after it,
 *  up to the next compaction); the model's output (a source starting `output`) by the call that wrote it too. */
export function sourcesOf(pieces: { t: number; source: string; size: number }[], usage: Usage[], compactions: number[]): Record<string, number> {
  const calls = usage.map((u) => u.t).sort((a, b) => a - b);
  const cuts = [...compactions].sort((a, b) => a - b);
  // The calls in (t, the next compaction after t), and in [t, ...) for a call's own output.
  const readers = (t: number, inclusive: boolean) => {
    const end = cuts.find((c) => c > t) ?? Infinity;
    return calls.filter((c) => (inclusive ? c >= t : c > t) && c < end).length;
  };
  const out: Record<string, number> = {};
  for (const p of pieces) out[p.source] = (out[p.source] ?? 0) + p.size * readers(p.t, p.source.startsWith("output"));
  return out;
}

/** Spend by policy (#3448): each policy's runs, layers landed (or handed off, offline), and tokens and
 *  tool calls per landed layer, overall and as the spread of the runs' own (those that landed one). */
export function byPolicy(runs: Run[], since: number, until: number, prs: Pr[] | null) {
  const merged = prs === null ? null : new Set(prs.map((p) => p.number));
  const groups = new Map<string, Run[]>();
  for (const r of runs) if (!r.main) groups.set(r.policy ?? "(none)", [...(groups.get(r.policy ?? "(none)") ?? []), r]);
  return [...groups.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([policy, rs]) => {
    const each = rs.map((r) => {
      const layers = r.handoffs.filter((h) => h.t >= since && h.t < until && (merged === null || merged.has(h.pr))).length;
      return { spend: r.usage.filter((u) => u.t >= since && u.t < until).reduce((a, u) => a + spend(u), 0), tools: r.toolTimes.filter((t) => t >= since && t < until).length, layers };
    });
    const layers = each.reduce((a, x) => a + x.layers, 0);
    const total = each.reduce((a, x) => a + x.spend, 0), tools = each.reduce((a, x) => a + x.tools, 0);
    const perRun = each.filter((x) => x.layers > 0).map((x) => x.spend / x.layers).sort((a, b) => a - b);
    return { policy, runs: rs.length, landing: perRun.length, layers, landedBy: merged === null ? "handed off" : "merged",
      spend: total, perLayer: layers ? total / layers : null, toolsPerLayer: layers ? tools / layers : null,
      min: perRun[0] ?? null, median: perRun.length ? perRun[Math.floor((perRun.length - 1) / 2)]! : null, max: perRun.at(-1) ?? null };
  });
}

/** The agents' context by source, summed over the runs, largest first. */
export function sourceTotals(runs: Run[]): { source: string; weight: number; share: number }[] {
  const sum = new Map<string, number>();
  for (const r of runs) if (!r.main) for (const [k, v] of Object.entries(r.sources)) sum.set(k, (sum.get(k) ?? 0) + v);
  const all = [...sum.values()].reduce((a, v) => a + v, 0);
  return [...sum.entries()].map(([source, weight]) => ({ source, weight, share: all ? weight / all : 0 })).sort((a, b) => b.weight - a.weight || (a.source < b.source ? -1 : 1));
}

/** The part of each span inside the window. */
export function clip(spans: Span[], since: number, until: number): Span[] {
  return spans.map(([a, b]): Span => [Math.max(a, since), Math.min(b, until)]).filter(([a, b]) => b > a);
}

export const hours = (spans: Span[]) => spans.reduce((sum, [a, b]) => sum + (b - a), 0) / 3600;

/** Spans merged where they touch or overlap. */
export function union(spans: Span[]): Span[] {
  const out: Span[] = [];
  for (const [a, b] of [...spans].sort((x, y) => x[0] - y[0])) {
    const last = out[out.length - 1];
    if (last !== undefined && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

/** The longest stretch of the window with fewer than `n` of the span lists active at once. */
export function longestBelow(lists: Span[][], n: number, since: number, until: number): Span | null {
  const events: [number, number][] = [];
  for (const spans of lists) for (const [a, b] of union(spans)) events.push([a, 1], [b, -1]);
  events.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  let active = 0;
  let from: number | null = since;
  let best: Span | null = null;
  const close = (t: number) => {
    if (from !== null && t > from && (best === null || t - from > best[1] - best[0])) best = [from, t];
  };
  for (const [t, step] of events) {
    const before = active;
    active += step;
    if (before < n && active >= n) {
      close(t);
      from = null;
    } else if (before >= n && active < n) from = t;
  }
  close(until);
  return best;
}

/** The Kind of a whole run, when it has one whatever its tasks: `--assign`'s by its description, or
 *  meta for a main session and for integration work (the merge coordinator's brief names feature
 *  issues, and its time is still meta). Else null: the run's Kind is by task. */
export function wholeKind(run: Run, assign: [RegExp, Kind][]): Kind | null {
  for (const [pattern, kind] of assign) if (pattern.test(run.description)) return kind;
  return run.main || INTEGRATION.test(run.description) ? "Meta" : null;
}

/** A run's Kind when it is taken as one task: the whole run's, else its first issue's that has one. */
export function kindOf(run: Run, kinds: Map<number, Kind>, assign: [RegExp, Kind][]): Kind | null {
  const whole = wholeKind(run, assign);
  if (whole) return whole;
  for (const n of run.issues) if (kinds.has(n)) return kinds.get(n)!;
  return null;
}

export type Shares = Record<Kind | "none", number>;

/** A run's hours by Kind, task by task: each task's part of `spans` (from its message to the next
 *  one), shared equally among the Kinds of the issues it assigns. A task that assigns no issue with a
 *  Kind continues the task before it; the first such takes the run's first issue that has a Kind. */
export function sharesOf(run: Run, spans: Span[], kinds: Map<number, Kind>, assign: [RegExp, Kind][]): Shares {
  const out: Shares = { Introspection: 0, Meta: 0, Feature: 0, none: 0 };
  const whole = wholeKind(run, assign);
  if (whole || run.tasks.length === 0) {
    out[whole ?? kindOf(run, kinds, assign) ?? "none"] += hours(spans);
    return out;
  }
  const first = run.issues.find((n) => kinds.has(n));
  let before: Kind[] = first === undefined ? [] : [kinds.get(first)!];
  run.tasks.forEach((task, i) => {
    const named = task.issues.filter((n) => kinds.has(n)).map((n) => kinds.get(n)!);
    const assigned = assign.find(([pattern]) => pattern.test(task.text));
    const of = assigned ? [assigned[1]] : named.length > 0 ? named : before;
    before = of;
    const time = hours(clip(spans, i === 0 ? -Infinity : task.t, run.tasks[i + 1]?.t ?? Infinity));
    if (of.length === 0) out.none += time;
    for (const kind of of) out[kind] += time / of.length;
  });
  return out;
}

export type Pr = { number: number; title: string; mergedAt: string; lines: number; issues: number[]; handoffAt: string | null };

/** A PR's Kind: its issues' commonest, else by its title's prefix, else none. */
export function prKind(pr: Pr, kinds: Map<number, Kind>): Kind | null {
  const named = [...pr.issues, ...[...pr.title.matchAll(/#(\d+)/g)].map((m) => Number(m[1]))];
  const count = new Map<Kind, number>();
  for (const n of named) if (kinds.has(n)) count.set(kinds.get(n)!, (count.get(kinds.get(n)!) ?? 0) + 1);
  const top = [...count.entries()].sort((a, b) => b[1] - a[1])[0];
  if (top) return top[0];
  const title = pr.title.toLowerCase();
  if (/introspection|audit|cost point|spill|feature.order|payoff/.test(title)) return "Introspection";
  if (/^(tools?|docs?|presubmit|planning|schedule|trajectory|facts|check|expect|fuzz|bench|testkit|strategies|parsimony|ledger|readme|adr|rfc|flow|agents?|tests?|difftest|mutants|skill|build|bazel|typescript|harness|\w+_testing)\b/.test(title)) return "Meta";
  if (/^(types|eval|lower|base|ast|syntax|parser|lexer|cli|unicode|numtext|bigfloat|bigint|nat|ir|compile|treeform|syntax_treeform|verne|conformance)\b/.test(title)) return "Feature";
  return null;
}

/** A batch presubmit's outcome, from its log: passed, the step it failed in and the first error, or unknown. */
export function batchOutcome(log: string): { passed: boolean | null; step: string; error: string } {
  if (/^Presubmit passed for /m.test(log)) return { passed: true, step: "", error: "" };
  const steps = [...log.matchAll(/^== (.*)$/gm)];
  const step = steps[steps.length - 1]?.[1] ?? "";
  const error = /^(error: .*|ERROR: .*|Executed .* fails? locally.*)$/m.exec(log.replace(/\x1b\[[0-9;]*m/g, ""));
  // No error, and the last line isn't the wrapper's `exit N` (a step prints one too, mid-log): the run
  // hasn't ended, or was cut off.
  if (!error && !/^(exit|PRESUBMIT-EXIT) \d+$/.test(log.trimEnd().split("\n").pop() ?? "")) return { passed: null, step, error: "no outcome in the log (still running?)" };
  return { passed: false, step, error: (error?.[1] ?? "").slice(0, 160) };
}

/** Each task's share of a run's cost in the window: the calls and tool uses from its message to the next. */
export function taskCosts(run: Run, since: number, until: number) {
  const within = (t: number) => t >= since && t < until;
  return run.tasks.map((task, i) => {
    const from = i === 0 ? -Infinity : task.t, to = run.tasks[i + 1]?.t ?? Infinity;
    const inTask = (t: number) => within(t) && t >= from && t < to;
    return { t: task.t, issues: task.issues.slice(0, 8), spend: run.usage.filter((u) => inTask(u.t)).reduce((a, u) => a + spend(u), 0), tools: run.toolTimes.filter(inTask).length };
  }).filter((x) => x.spend > 0 || x.tools > 0);
}

/**
 * The cost side of #3412, by role: tokens spent and tool calls in the window, against the output, the
 * layers handed off in the window and those of them merged (`prs`; null offline). Per landed layer is the
 * measurement for the velocity:spillage setting; it proposes no value. With the hand ledger, each of its
 * rows beside the run whose last context it recorded.
 */
export function costOf(runs: Run[], all: Run[], since: number, until: number, prs: Pr[] | null, roles: [RegExp, Role][], ledger: LedgerRow[] | null) {
  const merged = prs === null ? null : new Set(prs.map((p) => p.number));
  const by = new Map<Role, { runs: number; hours: number; spend: number; output: number; tools: number; handedOff: number; landed: number | null }>();
  for (const r of runs) {
    const role = roleOf(r, roles);
    const e = by.get(role) ?? { runs: 0, hours: 0, spend: 0, output: 0, tools: 0, handedOff: 0, landed: merged === null ? null : 0 };
    const usage = r.usage.filter((u) => u.t >= since && u.t < until);
    const handed = r.handoffs.filter((h) => h.t >= since && h.t < until);
    by.set(role, {
      runs: e.runs + 1, hours: e.hours + hours(r.spans), spend: e.spend + usage.reduce((a, u) => a + spend(u), 0),
      output: e.output + usage.reduce((a, u) => a + u.output, 0), tools: e.tools + r.toolTimes.filter((t) => t >= since && t < until).length,
      handedOff: e.handedOff + handed.length, landed: merged === null ? null : e.landed! + handed.filter((h) => merged.has(h.pr)).length,
    });
  }
  const per = (x: number, n: number | null) => (n ? x / n : null);
  // Lanes and the coordinator hand nothing off: their output is every layer merged in the window.
  const mergedHere = prs === null ? null : prs.filter((p) => Date.parse(p.mergedAt) / 1000 >= since && Date.parse(p.mergedAt) / 1000 < until).length;
  const roleRows = ROLES.filter((k) => by.has(k)).map((role) => {
    const e = by.get(role)!;
    return { role, ...e, spendPerLanded: per(e.spend, e.landed), toolsPerLanded: per(e.tools, e.landed), spendPerHandedOff: per(e.spend, e.handedOff),
      spendPerMerged: per(e.spend, mergedHere) };
  });
  // A ledger row is matched to the run whose last context it recorded; failing that (a run resumed since),
  // to the one run whose tool calls are the ledger's or up to 3 more (the notification counts a few fewer).
  const near = (row: LedgerRow) => {
    const close = all.filter((r) => !r.main && r.tools >= row.tools && r.tools <= row.tools + 3);
    return close.length === 1 ? close[0]! : null;
  };
  const ledgerRows = ledger === null ? null : ledger.map((row) => {
    const run = all.find((r) => !r.main && r.final === row.tokens) ?? near(row);
    const runSpend = run ? run.usage.reduce((a, u) => a + spend(u), 0) : null;
    return { ...row, run: run?.id ?? null, description: run?.description ?? null, roleByTool: run ? roleOf(run, roles) : null,
      spend: runSpend, spendOverFinal: runSpend !== null && row.tokens > 0 ? runSpend / row.tokens : null, toolsSeen: run?.tools ?? null, handedOff: run?.handoffs.length ?? null };
  });
  return { roles: roleRows, merged: mergedHere, ledger: ledgerRows };
}

export type Report = ReturnType<typeof report>;

/** The report's numbers, from the runs and what GitHub gave. */
export function report(all: Run[], since: number, until: number, kinds: Map<number, Kind>, assign: [RegExp, Kind][], prs: Pr[] | null, pool: number | null, fewerThan: number, logs: Map<string, string>, more: string[] = [], costs: { roles?: [RegExp, Role][]; ledger?: LedgerRow[] } = {}) {
  const runs = all.map((r) => ({ ...r, spans: clip(r.spans, since, until), calls: r.calls.filter((c) => c.t >= since && c.t < until), batchLogs: r.batchLogs.filter((b) => b.t >= since && b.t < until) })).filter((r) => r.spans.length > 0 || r.calls.length > 0);
  // `all`'s spans, not the clipped ones, say which task a stretch belongs to; the clip is by the window.
  const rows = runs.map((r) => ({ run: r, shares: sharesOf(r, r.spans, kinds, assign), hours: hours(r.spans) }));
  const agents = rows.filter((x) => !x.run.main);
  const time: Record<string, number> = { Introspection: 0, Meta: 0, Feature: 0, none: 0 };
  for (const x of rows) for (const k of [...KINDS, "none"] as const) time[k]! += x.shares[k];
  const coordinator = rows.filter((x) => x.run.main).reduce((s, x) => s + x.hours, 0);
  const integration = agents.filter((x) => INTEGRATION.test(x.run.description)).reduce((s, x) => s + x.hours, 0);

  const byWorktree = new Map<string, Span[]>();
  for (const x of agents) byWorktree.set(x.run.worktree || "(none)", [...(byWorktree.get(x.run.worktree || "(none)") ?? []), ...x.run.spans]);
  const worktrees = [...byWorktree.entries()].map(([name, spans]) => ({ name, hours: hours(union(spans)) })).sort((a, b) => (a.name < b.name ? -1 : 1));
  const wall = (until - since) / 3600;
  const size = pool ?? worktrees.filter((w) => w.name !== "(none)").length;
  const quiet = longestBelow(agents.map((x) => x.run.spans), fewerThan, since, until);

  const classes = new Map<string, { calls: number; hours: number; long: number; longHours: number }>();
  const signals = new Map<string, { calls: number; hours: number }>();
  let dev = { calls: 0, hours: 0 };
  const conflicts = new Map<string, number>();
  for (const x of agents) {
    for (const c of x.run.calls) {
      for (const s of c.signals) {
        const e = signals.get(s) ?? { calls: 0, hours: 0 };
        signals.set(s, { calls: e.calls + 1, hours: e.hours + c.dur / 3600 });
      }
      if (c.background) continue;
      const e = classes.get(c.cls) ?? { calls: 0, hours: 0, long: 0, longHours: 0 };
      const long = c.dur > 120;
      classes.set(c.cls, { calls: e.calls + 1, hours: e.hours + c.dur / 3600, long: e.long + (long ? 1 : 0), longHours: e.longHours + (long ? c.dur / 3600 : 0) });
      if (c.dev) dev = { calls: dev.calls + 1, hours: dev.hours + c.dur / 3600 };
    }
  }
  for (const r of runs) for (const f of r.conflicts) conflicts.set(f, (conflicts.get(f) ?? 0) + 1);

  const batches = [...new Set([...runs.flatMap((r) => r.batchLogs.map((b) => b.path)), ...more])].map((path) => ({ path, ...(logs.has(path) ? batchOutcome(logs.get(path)!) : { passed: null, step: "", error: "log not found" }) }));

  const merged = prs?.filter((p) => Date.parse(p.mergedAt) / 1000 >= since && Date.parse(p.mergedAt) / 1000 < until) ?? null;
  const count: Record<string, number> = { Introspection: 0, Meta: 0, Feature: 0, none: 0 };
  const lines: Record<string, number> = { Introspection: 0, Meta: 0, Feature: 0, none: 0 };
  const waits: number[] = [];
  for (const p of merged ?? []) {
    const k = prKind(p, kinds) ?? "none";
    count[k]! += 1;
    lines[k]! += p.lines;
    if (p.handoffAt) waits.push((Date.parse(p.mergedAt) - Date.parse(p.handoffAt)) / 3.6e6);
  }
  waits.sort((a, b) => a - b);
  const at = (q: number) => (waits.length ? waits[Math.min(waits.length - 1, Math.floor(q * waits.length))]! : 0);

  const cost = costOf(runs, all, since, until, prs, costs.roles ?? [], costs.ledger ?? null);
  const policies = byPolicy(runs, since, until, prs);
  const sources = sourceTotals(runs);

  return {
    since, until, wall, cost, policies, sources,
    agentRuns: agents.length,
    agentHours: agents.reduce((s, x) => s + x.hours, 0),
    coordinator, integration, time,
    unassigned: rows.filter((x) => x.shares.none > 0).map((x) => ({ id: x.run.id, description: x.run.description, hours: x.shares.none })),
    prs: merged === null ? null : { merged: merged.length, count, lines, handoff: { prs: waits.length, median: at(0.5), p90: at(0.9), longest: waits[waits.length - 1] ?? 0 } },
    pool: { size, worktrees, busy: worktrees.filter((w) => w.name !== "(none)").reduce((s, w) => s + w.hours, 0), capacity: size * wall, fewerThan, quiet },
    classes: [...classes.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.hours - a.hours),
    dev, signals: [...signals.entries()].map(([name, v]) => ({ name, ...v })),
    conflicts: [...conflicts.entries()].map(([path, n]) => ({ path, n })).sort((a, b) => b.n - a.n || (a.path < b.path ? -1 : 1)),
    batches,
    rows: rows.map((x) => ({ id: x.run.id, main: x.run.main, description: x.run.description, issue: x.run.issues[0] ?? null, tasks: x.run.tasks.filter((k, i) => i === 0 || (k.t >= since && k.t < until)).length, shares: x.shares, worktree: x.run.worktree, hours: x.hours, tools: x.run.tools, tokens: x.run.tokens, role: roleOf(x.run, costs.roles ?? []), spend: x.run.usage.filter((u) => u.t >= since && u.t < until).reduce((a, u) => a + spend(u), 0), final: x.run.final, handoffs: x.run.handoffs.filter((h) => h.t >= since && h.t < until).map((h) => h.pr), byTask: taskCosts(x.run, since, until) })),
  };
}

const h = (x: number) => x.toFixed(1);
const pct = (x: number, of: number) => (of > 0 ? `${Math.round((100 * x) / of)}%` : "-");
const utc = (t: number) => new Date(t * 1000).toISOString().slice(0, 16).replace("T", " ") + "Z";

const mtok = (x: number) => (x / 1e6).toFixed(1);
const maybe = (x: number | null, f: (x: number) => string) => (x === null ? "-" : f(x));

/** The cost section (#3412): tokens and tool calls by role, per layer handed off and per layer landed. */
export function renderCost(c: Report["cost"]): string[] {
  const out = ["## Cost per layer (#3412)", "",
    "Tokens are spent tokens: every model call's input, cache reads and writes, and output, each call counted once. "
    + "Cache reads are most of them. A layer is a PR handed off with `handoff.sh` in the window; landed, one of those merged.", "",
    `The last column divides by every PR merged in the window (${c.merged ?? "unknown offline"}): the measure for lanes and the coordinator, which hand nothing off.`, "",
    "| Role | Runs | Hours | Tokens (M) | Output (M) | Tool calls | Handed off | Landed | Tokens (M) per landed layer | Tool calls per landed layer | Tokens (M) per layer handed off | Tokens (M) per PR merged in the window |",
    "|---|---|---|---|---|---|---|---|---|---|---|---|"];
  for (const x of c.roles) {
    out.push(`| ${x.role} | ${x.runs} | ${h(x.hours)} | ${mtok(x.spend)} | ${mtok(x.output)} | ${x.tools} | ${x.handedOff} | ${maybe(x.landed, String)} | ${maybe(x.spendPerLanded, mtok)} | ${maybe(x.toolsPerLanded, (v) => v.toFixed(0))} | ${maybe(x.spendPerHandedOff, mtok)} | ${maybe(x.spendPerMerged, mtok)} |`);
  }
  out.push("");
  if (c.ledger !== null) {
    out.push("**Against the hand ledger** (`scratch/economics/runs.tsv`). A task notification's tokens are the run's last context, "
      + "not what it spent; each row is matched to the run whose last call had exactly that context, else to the one run with its tool calls or up to 3 more.", "",
      "| Ledger task | Ledger role | Role here | Ledger tokens (last context) | Tokens spent (M) | Spent / ledger | Tool calls, ledger / here | Layers, ledger / handed off |",
      "|---|---|---|---|---|---|---|---|");
    for (const l of c.ledger) {
      out.push(`| ${l.task.replaceAll("|", "\\|")} | ${l.role} | ${l.roleByTool ?? "(no run matched)"} | ${l.tokens} | ${maybe(l.spend, mtok)} | ${maybe(l.spendOverFinal, (v) => `${v.toFixed(0)}x`)} | ${l.tools} / ${maybe(l.toolsSeen, String)} | ${l.layers} / ${maybe(l.handedOff, String)} |`);
    }
    out.push("");
  }
  return out;
}

/** The policy and source sections (#3448, #3412 (d)). */
export function renderPolicies(r: Pick<Report, "policies" | "sources">): string[] {
  const out = ["## Spend by policy (#3448)", "",
    "A run's policy is its brief's `policy:` line, else its handoff's `--policy`. Per layer divides the policy's tokens by its layers "
    + `(${r.policies[0]?.landedBy ?? "merged"}); the spread is of the runs' own tokens per layer, over the runs that have one.`, "",
    "| Policy | Runs | Runs with a layer | Layers | Tokens (M) | Tokens (M) per layer | Tool calls per layer | Spread per run (M): min / median / max |",
    "|---|---|---|---|---|---|---|---|"];
  for (const p of r.policies) {
    out.push(`| ${p.policy} | ${p.runs} | ${p.landing} | ${p.layers} | ${mtok(p.spend)} | ${maybe(p.perLayer, mtok)} | ${maybe(p.toolsPerLayer, (v) => v.toFixed(0))} | ${maybe(p.min, mtok)} / ${maybe(p.median, mtok)} / ${maybe(p.max, mtok)} |`);
  }
  out.push("", "## Agents' context by source (#3412 (d))", "",
    "Estimated tokens (4 characters a token) times the model calls that read them, until a compaction; the model's output by the call that wrote it too. "
    + "Thinking may be dropped from later calls, so its row is an upper bound. For comparing sources, not a bill.", "",
    "| Source | Token-reads (M) | Share |", "|---|---|---|");
  for (const s of r.sources.slice(0, 20)) out.push(`| ${s.source} | ${mtok(s.weight)} | ${pct(s.share, 1)} |`);
  out.push("");
  return out;
}

/** The report as Markdown. */
export function render(r: Report, withRuns: boolean): string {
  const out: string[] = [];
  const total = KINDS.reduce((s, k) => s + r.time[k]!, 0);
  const ratio = (v: Record<string, number>, of: number) => KINDS.map((k) => (of > 0 ? Math.round((100 * v[k]!) / of) : 0)).join(" : ");
  out.push(`# Pool report: ${utc(r.since)} to ${utc(r.until)} (${h(r.wall)} h)`, "");
  out.push(`## Introspection:meta:feature, against ${KINDS.map((k) => TARGET[k]).join(":")} by time`, "");
  out.push(`**By time: ${ratio(r.time, total)}.** ${r.agentRuns} agent runs, ${h(r.agentHours)} agent-hours; the main sessions' own time, ${h(r.coordinator)} h, is meta.`, "");
  out.push("| | Introspection | Meta | Feature | No Kind |", "|---|---|---|---|---|");
  const cells = (v: Record<string, number>, of: number, f: (x: number) => string) => [...KINDS, "none"].map((k) => `${f(v[k]!)}${k === "none" ? "" : ` (${pct(v[k]!, of)})`}`).join(" | ");
  out.push(`| Time, agent-hours (${h(total)}) | ${cells(r.time, total, h)} |`);
  if (r.prs) {
    const n = KINDS.reduce((s, k) => s + r.prs!.count[k]!, 0);
    const l = KINDS.reduce((s, k) => s + r.prs!.lines[k]!, 0);
    out.push(`| Merged PRs (${r.prs.merged}) | ${cells(r.prs.count, n, String)} |`, `| Lines changed (${l}) | ${cells(r.prs.lines, l, String)} |`);
  }
  out.push("", `Over or under its share, in points: ${KINDS.map((k) => `${k.toLowerCase()} ${total > 0 ? ((x) => (x >= 0 ? "+" : "") + x)(Math.round((100 * r.time[k]!) / total) - TARGET[k]) : 0}`).join(", ")}.`);
  if (r.unassigned.length > 0) {
    out.push("", `**${r.unassigned.length} runs have time with no Kind** (${h(r.time.none!)} h, left out of the ratio). Give each one with \`--assign 'REGEX=KIND'\`:`, "");
    for (const u of r.unassigned) out.push(`- ${u.description || u.id} (${h(u.hours)} h)`);
  }
  out.push("", "## Pool utilisation", "");
  out.push(`Busy ${pct(r.pool.busy, r.pool.capacity)} of the time: ${h(r.pool.busy)} of ${h(r.pool.capacity)} worktree-hours (${r.pool.size} worktrees), so ${h(r.pool.capacity - r.pool.busy)} idle.`);
  if (r.pool.quiet) out.push(`The longest stretch with fewer than ${r.pool.fewerThan} agents running: ${utc(r.pool.quiet[0])} to ${utc(r.pool.quiet[1])} (${h((r.pool.quiet[1] - r.pool.quiet[0]) / 3600)} h).`);
  out.push("", "| Worktree | Busy hours | Of the window |", "|---|---|---|");
  for (const w of r.pool.worktrees) out.push(`| ${w.name} | ${h(w.hours)} | ${pct(w.hours, r.wall)} |`);
  out.push("", "## Tool time (agents' foreground Bash calls)", "", "| Class | Calls | Hours | Of agent time | Calls over 2 min | Their hours |", "|---|---|---|---|---|---|");
  for (const c of r.classes) out.push(`| ${c.name} | ${c.calls} | ${h(c.hours)} | ${pct(c.hours, r.agentHours)} | ${c.long} | ${h(c.longHours)} |`);
  out.push("", `Of the Bazel time, \`.dev\` loops: ${r.dev.calls} calls, ${h(r.dev.hours)} h.`, "", "| Signal in a call's output | Calls | Their hours |", "|---|---|---|");
  for (const s of r.signals) out.push(`| ${s.name} | ${s.calls} | ${h(s.hours)} |`);
  out.push("", "## Integration", "", `${h(r.integration + r.coordinator)} h: ${h(r.integration)} h of agents on Handoff, Float, rebases and merges, and ${h(r.coordinator)} h of the main sessions.`);
  const files = r.conflicts.reduce((s, c) => s + c.n, 0);
  out.push(`${files} conflicted files reported, ${r.conflicts.length} distinct.`, "");
  if (r.conflicts.length > 0) {
    out.push("| File | Conflicts |", "|---|---|");
    for (const c of r.conflicts.slice(0, 12)) out.push(`| \`${c.path}\` | ${c.n} |`);
    out.push("");
  }
  if (r.prs) out.push(`**Hand-off to merge** (${r.prs.handoff.prs} PRs with the \`handoff\` label): median ${r.prs.handoff.median.toFixed(2)} h, 90th percentile ${h(r.prs.handoff.p90)} h, longest ${h(r.prs.handoff.longest)} h.`, "");
  const failed = r.batches.filter((b) => b.passed === false);
  const known = r.batches.filter((b) => b.passed !== null).length;
  out.push("## Batch presubmits", "", `${r.batches.length} started; of the ${known} whose log gives an outcome, ${failed.length} failed${known > 0 ? ` (${pct(failed.length, known)})` : ""}.`, "");
  if (failed.length > 0) {
    out.push("| Log | Failed in | First error |", "|---|---|---|");
    for (const b of failed) out.push(`| \`${basename(b.path)}\` | ${b.step} | ${b.error.replaceAll("|", "\\|")} |`);
    out.push("");
  }
  out.push(...renderCost(r.cost));
  out.push(...renderPolicies(r));
  if (withRuns) {
    out.push("## Runs", "", "| Run | Tasks | Hours by Kind | Worktree | Hours | Tool calls | Tokens out | Tokens read from cache (M) |", "|---|---|---|---|---|---|---|---|");
    const split = (s: Shares) => ([...KINDS, "none"] as const).filter((k) => s[k] >= 0.05).map((k) => `${k === "none" ? "?" : k} ${h(s[k])}`).join(", ");
    for (const x of [...r.rows].sort((a, b) => b.hours - a.hours)) {
      out.push(`| ${x.main ? "(main session)" : x.description || x.id} | ${x.main ? "" : x.tasks} | ${split(x.shares)} | ${x.worktree} | ${h(x.hours)} | ${x.tools} | ${x.tokens.output} | ${(x.tokens.cacheRead / 1e6).toFixed(1)} |`);
    }
    out.push("");
  }
  return out.join("\n");
}

/** The transcripts under `dir`: each main session, and each of its agents with its description. */
export async function readRuns(dir: string, since: number): Promise<Run[]> {
  const runs: Run[] = [];
  const read = async (path: string, reader: Reader, gap: number) => {
    // A transcript last written before the window has nothing in it.
    if (statSync(path).mtimeMs / 1000 < since) return;
    for await (const line of createInterface({ input: createReadStream(path), crlfDelay: Infinity })) reader.line(line);
    runs.push(reader.finish(gap));
  };
  for (const name of readdirSync(dir).sort()) {
    if (name.endsWith(".jsonl")) await read(join(dir, name), new Reader(name.replace(/\.jsonl$/, "").slice(0, 8), true, ""), MAIN_GAP);
    const agents = join(dir, name, "subagents");
    if (!existsSync(agents)) continue;
    for (const file of readdirSync(agents).sort()) {
      if (!file.endsWith(".jsonl")) continue;
      let description = "";
      try {
        description = JSON.parse(readFileSync(join(agents, file.replace(/\.jsonl$/, ".meta.json")), "utf8")).description ?? "";
      } catch {
        // No meta file: the run has no description.
      }
      await read(join(agents, file), new Reader(file.replace(/^agent-|\.jsonl$/g, ""), false, description), AGENT_GAP);
    }
  }
  return runs;
}

/** Issue kinds from `gh project item-list`'s JSON, or from a `{"N": "Kind"}` map. */
export function readKinds(text: string): Map<number, Kind> {
  const data = JSON.parse(text);
  const kinds = new Map<number, Kind>();
  const put = (n: unknown, k: unknown) => {
    if (Number.isInteger(Number(n)) && KINDS.includes(k as Kind)) kinds.set(Number(n), k as Kind);
  };
  if (Array.isArray(data.items)) for (const item of data.items) put(item.content?.number, item.kind);
  else for (const [n, k] of Object.entries(data)) put(n, k);
  return kinds;
}

function gh(args: string[]): string {
  const run = spawnSync("gh", args, { encoding: "utf8", maxBuffer: 1 << 28 });
  if (run.status !== 0) throw new Error(`gh ${args.slice(0, 3).join(" ")} failed: ${run.stderr.trim().split("\n")[0]}`);
  return run.stdout;
}

/** The PRs merged since `since`, each with the time of its first `handoff` label. */
function fetchPrs(since: number): Pr[] {
  const day = new Date(since * 1000).toISOString().slice(0, 10);
  const list = JSON.parse(gh(["pr", "list", "--state", "merged", "--search", `merged:>=${day}`, "--limit", "2000", "--json", "number,title,mergedAt,additions,deletions,closingIssuesReferences"]));
  const prs: Pr[] = list.map((p: any) => ({ number: p.number, title: p.title, mergedAt: p.mergedAt, lines: p.additions + p.deletions, issues: (p.closingIssuesReferences ?? []).map((i: any) => i.number), handoffAt: null }));
  const byNumber = new Map(prs.map((p) => [p.number, p]));
  for (let i = 0; i < prs.length; i += 40) {
    const parts = prs.slice(i, i + 40).map((p) => `p${p.number}: pullRequest(number: ${p.number}) { timelineItems(itemTypes: [LABELED_EVENT], first: 40) { nodes { ... on LabeledEvent { createdAt label { name } } } } }`);
    const data = JSON.parse(gh(["api", "graphql", "-f", `query={ repository(owner: "${OWNER}", name: "verne") { ${parts.join(" ")} } }`])).data.repository;
    for (const [key, value] of Object.entries<any>(data)) {
      const first = value.timelineItems.nodes.find((n: any) => n.label?.name === "handoff");
      if (first) byNumber.get(Number(key.slice(1)))!.handoffAt = first.createdAt;
    }
  }
  return prs;
}

/** The transcripts of this clone: Claude Code names the folder by the main checkout's path. */
function transcriptsDir(): string {
  const common = spawnSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: ROOT, encoding: "utf8" }).stdout.trim();
  const main = common ? dirname(common) : ROOT;
  return join(homedir(), ".claude", "projects", main.replaceAll("/", "-"));
}

function time(text: string, flag: string): number {
  const t = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(text) ? text : text + "Z") / 1000;
  if (Number.isNaN(t)) throw new Error(`${flag}: not a time: ${text} (as 2026-12-24T19:17Z)`);
  return t;
}

async function main(argv: string[]): Promise<number> {
  const opt = { since: "", until: "", transcripts: "", kinds: "", prs: "", pool: "", fewer: "2", ledger: "" };
  const roles: [RegExp, Role][] = [];
  const logDirs: string[] = [];
  const assign: [RegExp, Kind][] = [];
  const flags = new Set<string>();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    const value = () => argv[++i] ?? "";
    if (a === "--since") opt.since = value();
    else if (a === "--until") opt.until = value();
    else if (a === "--transcripts") opt.transcripts = value();
    else if (a === "--kinds") opt.kinds = value();
    else if (a === "--prs") opt.prs = value();
    else if (a === "--pool") opt.pool = value();
    else if (a === "--fewer-than") opt.fewer = value();
    else if (a === "--batch-logs") logDirs.push(value());
    else if (a === "--ledger") opt.ledger = value();
    else if (a === "--role") {
      const v = value();
      const at = v.lastIndexOf("=");
      const role = v.slice(at + 1) as Role;
      if (at < 1 || !ROLES.includes(role)) throw new Error(`--role: not REGEX=ROLE with ROLE one of ${ROLES.join(", ")}: ${v}`);
      roles.push([new RegExp(v.slice(0, at)), role]);
    }
    else if (a === "--assign") {
      const v = value();
      const at = v.lastIndexOf("=");
      const kind = v.slice(at + 1) as Kind;
      if (at < 1 || !KINDS.includes(kind)) throw new Error(`--assign: not REGEX=KIND with KIND one of ${KINDS.join(", ")}: ${v}`);
      assign.push([new RegExp(v.slice(0, at)), kind]);
    } else if (["--runs", "--json", "--offline"].includes(a)) flags.add(a);
    else throw new Error(`unknown argument ${a}`);
  }
  if (!opt.since) throw new Error("usage: pool_report.ts --since TIME [--until TIME] [--runs] [--json] [--offline] (see the file's head)");
  const since = time(opt.since, "--since");
  const until = opt.until ? time(opt.until, "--until") : Date.now() / 1000;
  const offline = flags.has("--offline");
  const kinds = opt.kinds ? readKinds(readFileSync(opt.kinds, "utf8")) : offline ? new Map<number, Kind>() : readKinds(gh(["project", "item-list", PROJECT, "--owner", OWNER, "--format", "json", "--limit", "5000"]));
  const prs: Pr[] | null = opt.prs ? JSON.parse(readFileSync(opt.prs, "utf8")) : offline ? null : fetchPrs(since);
  const runs = await readRuns(resolve(opt.transcripts || transcriptsDir()), since);
  const logs = new Map<string, string>();
  for (const path of runs.flatMap((r) => r.batchLogs.map((b) => b.path))) if (existsSync(path)) logs.set(path, readFileSync(path, "utf8"));
  const more: string[] = [];
  for (const d of logDirs) {
    for (const name of readdirSync(d).sort()) {
      const path = join(resolve(d), name);
      const written = statSync(path).mtimeMs / 1000;
      if (!name.endsWith(".log") || written < since || written >= until) continue;
      const text = readFileSync(path, "utf8");
      if (!/^presubmit of /m.test(text)) continue;
      logs.set(path, text);
      more.push(path);
    }
  }
  const ledger = opt.ledger ? readLedger(readFileSync(opt.ledger, "utf8")) : undefined;
  const result = report(runs, since, until, kinds, assign, prs, opt.pool ? Number(opt.pool) : null, Number(opt.fewer), logs, more, { roles, ledger });
  console.log(flags.has("--json") ? JSON.stringify({ ...result, prs: result.prs, allPrs: prs }, null, 1) : render(result, flags.has("--runs")));
  return 0;
}

if (import.meta.main) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e) => {
      console.error(`error: ${e instanceof Error ? e.message : e}`);
      process.exit(2);
    },
  );
}
