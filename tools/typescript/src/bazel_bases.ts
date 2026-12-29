#!/usr/bin/env bun
/**
 * Bazel's output bases on this machine, and what may be freed (the maintainer, 2026-12-27; #3245). The root
 * disk filled that evening: 32 bases of 14–40 GB each held about 650 GB, 10 of them (122 GB) orphans whose
 * worktree was gone. There is no shared `--disk_cache`, so each worktree's base holds its own build.
 *
 *     bun tools/typescript/src/bazel_bases.ts                   what it would do, with each base's size (a dry run)
 *     bun tools/typescript/src/bazel_bases.ts --apply           do it
 *     bun tools/typescript/src/bazel_bases.ts --idle-days N     a live base is idle after N days unused (default 3)
 *     bun tools/typescript/src/bazel_bases.ts --keep PATH...    never touch these workspaces' bases
 *     bun tools/typescript/src/bazel_bases.ts --no-size         skip `du` (it reads every file of every base)
 *
 * Each base under Bazel's output user root (`~/.cache/bazel/_bazel_$USER`, or `--root DIR`) names its
 * workspace in its `DO_NOT_BUILD_HERE` file. Then, for each (`decide`):
 * - **orphan**: its workspace is gone. Removed (`chmod -R u+w`, then `rm -rf`: Bazel's tree is read-only).
 * - **idle**: its workspace is live, but no build has run in it for `--idle-days` (the newest of the base's
 *   `command.log`, `command.profile.gz` and `java.log`), and no process works in the workspace (a process
 *   whose working directory is inside it: an agent's session, a shell, a build). Cleaned with `bazel clean`
 *   in the workspace, never `--expunge`: the server's and the external repositories' state stays.
 * - **busy**: its Bazel server is running (`server/server.pid.txt`'s process, whose command line names the
 *   base), or a process works in its workspace. Never touched.
 * - **kept**: in use within `--idle-days`, or named by `--keep`. Never touched.
 *
 * Not wanted (the maintainer, 2026-12-27): clearing a cache after each build or run ("too aggressive"). This
 * runs daily (docs/META_CYCLE.md), and dropping a worktree expunges its own base first
 * (`tools/shell/drop_worktree.sh`). Tests: `bazel_bases.test.ts`.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, readlinkSync, statSync } from "node:fs";
import { homedir, userInfo } from "node:os";
import { join } from "node:path";

/** What was read of one output base. */
export type Base = {
  /** The base's directory. */
  dir: string;
  /** Its workspace, from `DO_NOT_BUILD_HERE`; null when the file is missing. */
  workspace: string | null;
  /** Whether that workspace exists. */
  live: boolean;
  /** The last time a Bazel command ran in it, in ms since the epoch (0 if none is recorded). */
  lastUsed: number;
  /** Whether its Bazel server is running. */
  serverUp: boolean;
  /** Whether some process's working directory is inside its workspace. */
  worked: boolean;
  /** Its size in KB, or null when not measured. */
  kb: number | null;
};

export type Verdict = "orphan" | "idle" | "busy" | "kept" | "unknown";

const DAY = 86_400_000;

/**
 * What to do with a base: remove an orphan, clean an idle one, leave the rest. A base with no
 * `DO_NOT_BUILD_HERE` is `unknown` and left alone, as is one whose server runs even if its workspace is gone.
 */
export function decide(b: Base, now: number, idleDays: number, keep: Set<string>): Verdict {
  if (b.workspace === null) return "unknown";
  if (b.serverUp) return "busy";
  if (keep.has(b.workspace)) return "kept";
  if (!b.live) return "orphan";
  if (b.worked) return "busy";
  return now - b.lastUsed >= idleDays * DAY ? "idle" : "kept";
}

/** KB as GB, one decimal. */
export const gb = (kb: number): string => `${(kb / 1048576).toFixed(1)} GB`;

/** The rows of the report, by verdict then size, and the totals that `--apply` would free by verdict. */
export function report(rows: { base: Base; verdict: Verdict }[], now: number): { lines: string[]; freed: Map<Verdict, number> } {
  const order: Verdict[] = ["orphan", "idle", "busy", "kept", "unknown"];
  const sorted = [...rows].sort((a, b) => order.indexOf(a.verdict) - order.indexOf(b.verdict) || (b.base.kb ?? 0) - (a.base.kb ?? 0));
  const freed = new Map<Verdict, number>();
  const lines = sorted.map(({ base, verdict }) => {
    if (base.kb !== null) freed.set(verdict, (freed.get(verdict) ?? 0) + base.kb);
    const age = base.lastUsed === 0 ? "never" : `${((now - base.lastUsed) / DAY).toFixed(1)} d`;
    const size = base.kb === null ? "-" : gb(base.kb);
    return [verdict.padEnd(7), size.padStart(9), age.padStart(8), base.dir.split("/").pop(), base.workspace ?? "(no DO_NOT_BUILD_HERE)"].join("  ");
  });
  return { lines, freed };
}

/** The working directories of every process this user can read, resolved. */
function processDirs(): string[] {
  const out: string[] = [];
  for (const pid of readdirSync("/proc")) {
    if (!/^\d+$/.test(pid)) continue;
    try {
      out.push(readlinkSync(`/proc/${pid}/cwd`));
    } catch {
      // gone, or another user's
    }
  }
  return out;
}

/** Whether `pid` is alive and its command line names `base` (a Bazel server's names its output base). */
function serverRunning(base: string): boolean {
  const f = join(base, "server", "server.pid.txt");
  if (!existsSync(f)) return false;
  const pid = readFileSync(f, "utf8").trim();
  try {
    return readFileSync(`/proc/${pid}/cmdline`, "utf8").includes(base);
  } catch {
    return false;
  }
}

/** The newest of the files a Bazel command writes in the base. */
function lastUsed(base: string): number {
  let t = 0;
  for (const f of ["command.log", "command.profile.gz", "java.log"]) {
    try {
      t = Math.max(t, statSync(join(base, f)).mtimeMs);
    } catch {
      // not there
    }
  }
  return t;
}

/** The bases under `root`: every directory but Bazel's own `install` and `cache`. */
export function readBases(root: string, measure: boolean): Base[] {
  const dirs = processDirs();
  const bases: Base[] = [];
  for (const name of readdirSync(root).sort()) {
    const dir = join(root, name);
    if (name === "install" || name === "cache" || !statSync(dir).isDirectory()) continue;
    const marker = join(dir, "DO_NOT_BUILD_HERE");
    const workspace = existsSync(marker) ? readFileSync(marker, "utf8").trim() : null;
    const live = workspace !== null && existsSync(workspace);
    const worked = live && dirs.some((d) => d === workspace || d.startsWith(`${workspace}/`));
    bases.push({ dir, workspace, live, lastUsed: lastUsed(dir), serverUp: serverRunning(dir), worked, kb: null });
  }
  if (measure) {
    // One `du` for all: it reads every file, so this is the slow part (minutes over hundreds of GB).
    const r = spawnSync("du", ["-sk", ...bases.map((b) => b.dir)], { encoding: "utf8", maxBuffer: 1 << 24 });
    const kb = new Map(r.stdout.split("\n").filter(Boolean).map((l) => [l.slice(l.indexOf("\t") + 1), Number(l.slice(0, l.indexOf("\t")))] as const));
    for (const b of bases) b.kb = kb.get(b.dir) ?? null;
  }
  return bases;
}

function main(argv: string[]): number {
  const apply = argv.includes("--apply");
  const measure = !argv.includes("--no-size");
  const at = (flag: string) => argv.indexOf(flag);
  const idleDays = at("--idle-days") >= 0 ? Number(argv[at("--idle-days") + 1]) : 3;
  const root = at("--root") >= 0 ? argv[at("--root") + 1]! : join(homedir(), ".cache", "bazel", `_bazel_${userInfo().username}`);
  const keep = new Set<string>();
  if (at("--keep") >= 0) for (const p of argv.slice(at("--keep") + 1)) if (!p.startsWith("--")) keep.add(p.replace(/\/$/, ""));
  if (!Number.isFinite(idleDays) || idleDays < 1) {
    console.error("error: --idle-days takes a number of days, at least 1");
    return 2;
  }
  if (!existsSync(root)) {
    console.error(`error: no output user root at ${root}`);
    return 2;
  }
  const now = Date.now();
  const rows = readBases(root, measure).map((base) => ({ base, verdict: decide(base, now, idleDays, keep) }));
  const { lines, freed } = report(rows, now);
  console.log(["verdict", "     size", "  unused", "base", "workspace"].join("  "));
  for (const l of lines) console.log(l);
  if (measure) {
    console.log(`\norphans (removed): ${gb(freed.get("orphan") ?? 0)}; idle (cleaned, at most): ${gb(freed.get("idle") ?? 0)}; ` +
      `busy: ${gb(freed.get("busy") ?? 0)}; kept: ${gb(freed.get("kept") ?? 0)}`);
  }
  if (!apply) {
    console.log("a dry run: --apply removes the orphans and cleans the idle bases");
    return 0;
  }
  let failed = 0;
  for (const { base, verdict } of rows) {
    if (verdict === "orphan") {
      // Read again just before: a server may have started since.
      if (serverRunning(base.dir)) continue;
      const r = spawnSync("bash", ["-c", 'chmod -R u+w -- "$1" && rm -rf -- "$1"', "_", base.dir], { stdio: "inherit" });
      console.log(`${r.status === 0 ? "removed" : "FAILED to remove"} ${base.dir} (${base.workspace})`);
      if (r.status !== 0) failed++;
    } else if (verdict === "idle") {
      const r = spawnSync("bazel", ["--max_idle_secs=10", "clean"], { cwd: base.workspace!, stdio: "inherit" });
      console.log(`${r.status === 0 ? "cleaned" : "FAILED to clean"} ${base.workspace}`);
      if (r.status !== 0) failed++;
    }
  }
  return failed > 0 ? 1 : 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
