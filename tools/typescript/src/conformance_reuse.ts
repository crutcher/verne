#!/usr/bin/env bun
/**
 * Share Julia's answers across worktrees during presubmit (#3404).
 *
 *     bun tools/typescript/src/conformance_reuse.ts
 *
 * regenerate.sh owns the choice of programs, exclusions, pipes, statuses and
 * comparisons. Give it a private copy of the answers in its directory-specific
 * format. Publish only runs it chose to remember, and only if every expectation
 * stayed as it is: regenerate.sh ends with 0 even when it rewrites one, and a
 * run that went wrong once must not reach the others. If its key changes we miss.
 * Direct runs and alternate profiles keep their own behaviour.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileHash, juliaIdentity, storeDir } from "../lib/reuse.ts";
import { ROOT } from "../lib/toolkit.ts";

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const bytes = (s: string) => Buffer.from(s).toString("latin1");

// NUL cannot occur in a path. Reject either stream containing it before encoding.
// Keep the two spellings separate, including in diagnostics without a final newline.
export function relocate(s: string, dir: string, home: string, save: boolean): string {
  home = home.replace(/\/$/, "");
  const short = home && dir.startsWith(home + "/") ? "~" + dir.slice(home.length) : dir;
  if (save) return s.split(bytes(dir)).join("\0F").split(bytes(short)).join("\0H");
  return s.split("\0F").join(bytes(dir)).split("\0H").join(bytes(short));
}

type Entry = { local: string; shared: string };

export function entries(dir: string, temp: string, store: string, command: string[]): Entry[] {
  // Match which_julia and jl in tests/conformance/regenerate.sh. Use the same
  // shell expansion for the tool list and sort JULIA* in byte order.
  const binary = realpathSync(command[0]!);
  const stat = statSync(binary);
  const inputs = Bun.spawnSync(["bash", "-eo", "pipefail", "-c",
    "env | { grep '^JULIA' || true; } | LC_ALL=C sort; sha256sum tools/*.jl"], { cwd: dir });
  if (inputs.exitCode !== 0) throw new Error(inputs.stderr.toString());
  const suffix = `${stat.size} ${Math.floor(stat.mtimeMs / 1000)}\n${inputs.stdout}`;
  const which = hash([...command, binary, dir, ""].join("\n") + suffix);
  const portable = hash(JSON.stringify([command, juliaIdentity(command), suffix, fileHash(join(dir, "regenerate.sh")), fileHash(import.meta.path)]));
  const result: Entry[] = [];
  // Only these calls have a single, worktree-relative argument. multi/ runs
  // inside each program's own directory and can read neighbouring files.
  for (const source of new Bun.Glob("{run,syntax_errors,reports,unsupported}/*.jl").scanSync({ cwd: dir })) {
    const data = readFileSync(join(dir, source));
    if (/@__FILE__|PROGRAM_FILE|source_path\(/.test(data.toString())) continue;
    const digest = createHash("sha256").update(data).digest("hex");
    for (const mode of ["split", "merged"]) {
      const key = (id: string) => hash(`${id}\0${mode}\0${source}\0${digest}  -\n`);
      const here = key(which), there = key(portable);
      result.push({ local: join(temp, "julia-runs", here.slice(0, 2), here),
        shared: join(store, "julia-runs-v2", there.slice(0, 2), there) });
    }
  }
  return result;
}

export function restore({ local, shared }: Entry, dir: string, home: string): boolean {
  if (!existsSync(shared)) return false;
  let record: unknown;
  try {
    record = JSON.parse(readFileSync(shared, "utf8"));
  } catch {
    return false;
  }
  if (!Array.isArray(record) || record.length !== 3) return false;
  const [code, out, err] = record;
  if ((code !== "0\n" && code !== "1\n") || typeof out !== "string" || typeof err !== "string") return false;
  mkdirSync(dirname(local), { recursive: true });
  writeFileSync(local + ".out", relocate(out, dir, home, false), "latin1");
  writeFileSync(local + ".err", relocate(err, dir, home, false), "latin1");
  writeFileSync(local + ".code", code);
  return true;
}

export function publish({ local, shared }: Entry, dir: string, home: string): void {
  if (!existsSync(local + ".code")) return;
  const code = readFileSync(local + ".code", "utf8");
  if (!/^[01]\n$/.test(code)) return;
  const out = readFileSync(local + ".out", "latin1"), err = readFileSync(local + ".err", "latin1");
  if (out.includes("\0") || err.includes("\0")) return;
  mkdirSync(dirname(shared), { recursive: true });
  const tmp = shared + "." + process.pid;
  writeFileSync(tmp, JSON.stringify([code, relocate(out, dir, home, true), relocate(err, dir, home, true)]));
  renameSync(tmp, shared);
}

/** Whether git sees no change under this folder. */
export function unchanged(dir: string): boolean {
  const seen = Bun.spawnSync(["git", "status", "--porcelain", "--", "."], { cwd: dir });
  return seen.exitCode === 0 && seen.stdout.length === 0;
}

if (import.meta.main) {
  const dir = realpathSync(join(ROOT, "tests/conformance"));
  const temp = mkdtempSync(join(tmpdir(), "conformance-"));
  try {
    const probe = Bun.spawnSync(["../../tools/shell/julia_probe.sh", "--command"], { cwd: dir, stderr: "inherit" });
    if (probe.exitCode !== 0) throw new Error("cannot find the reference Julia");
    const command = probe.stdout.toString().trimEnd().split("\n");
    const home = process.env.HOME ?? "";
    const runs = entries(dir, temp, resolve(storeDir()), command);
    const missing = runs.filter(run => !restore(run, dir, home));
    const child = Bun.spawn(["./regenerate.sh"], { cwd: dir, stdout: "inherit", stderr: "inherit",
      env: { ...process.env, CONFORMANCE_REUSE: "1", VERNE_REUSE_DIR: temp } });
    const code = await child.exited;
    if (code === 0 && unchanged(dir)) for (const run of missing) publish(run, dir, home);
    process.exitCode = code;
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
