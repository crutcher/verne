/**
 * Planting bugs safely (#650; ported from `tools/python/plant.py`, #2116): a run's lock and backups
 * (`Planting`), a plant's edits (`apply`), and a run of plants with their checks (`run`). The command
 * line is `src/plant.ts`; `lib/mutants.ts` plants its mutants through `Planting` (#829).
 *
 * - **One run at a time:** `build/plant.lock` holds the running tool's pid, and a second run refuses
 *   while that process is alive. A dead run's lock is restored from first.
 * - **The backups:** the lock also names them, kept by full path in a fresh directory, so that
 *   `--restore` can put a killed run's files back. SIGINT and SIGTERM restore before exiting; only
 *   `kill -9` needs `--restore`.
 * - **After restoring a `.py`,** the `__pycache__` beside it is deleted: a restored `.py` once ran as
 *   the plant from its bytecode.
 *
 * Files are read and written as Python's text mode does (`\r\n` and `\r` read as `\n`), and restored
 * byte for byte from their backups.
 */
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { writeOut } from "./output.ts";
import { pyRepr } from "./pyrepr.ts";
import { pyStrip, splitLines } from "./toolkit.ts";

export const LOCK = "build/plant.lock";

export class PlantError extends Error {}

/** A SIGINT or SIGTERM during a planting: Python's `KeyboardInterrupt`. Every file is restored before it leaves the planting. */
export class Interrupted extends Error {}

export type Edit = { file: string; old: string; new: string };
export type Plant = { name: string; edits: Edit[]; check?: string | null; caught_if?: string | null };
export type Spec = { check?: string | null; caught_if?: string | null; plants: Plant[] };
export type Manifest = { pid: number; backups: string; files: { file: string; backup: string }[] };

/** Whether process `pid` is alive (one of another user's counts). */
export function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

export function readLock(root: string): Manifest | null {
  const path = join(root, LOCK);
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, "utf8")) as Manifest;
}

/** Python's `json.dumps` of a lock: `", "` and `": "` between items, and every character past ASCII escaped. */
export function pyJson(v: unknown): string {
  if (typeof v === "string") {
    return JSON.stringify(v).replace(/[\u007f-\uffff]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, "0")}`);
  }
  if (Array.isArray(v)) return `[${v.map(pyJson).join(", ")}]`;
  if (v !== null && typeof v === "object") {
    return `{${Object.entries(v)
      .map(([k, x]) => `${pyJson(k)}: ${pyJson(x)}`)
      .join(", ")}}`;
  }
  return JSON.stringify(v);
}

/** A file's text as Python's `read_text` gives it: universal newlines. */
export const readText = (path: string) => readFileSync(path, "utf8").replace(/\r\n?/g, "\n");

/** Python's `str.count`: occurrences, without overlap; the empty string occurs once more than there are characters. */
export function count(text: string, sub: string): number {
  if (sub === "") return [...text].length + 1;
  let n = 0;
  for (let i = text.indexOf(sub); i !== -1; i = text.indexOf(sub, i + sub.length)) n++;
  return n;
}

/** `s[:n]!r`: Python's repr of the first `n` characters. */
const reprHead = (s: string, n: number) => pyRepr([...s].slice(0, n).join(""));

/** Copies each backup back over its file; returns the files that still differ. */
export function restoreFrom(manifest: Manifest): string[] {
  const bad: string[] = [];
  for (const entry of manifest.files) {
    copyFileSync(entry.backup, entry.file);
    if (!readFileSync(entry.file).equals(readFileSync(entry.backup))) bad.push(entry.file);
    if (extname(entry.file) === ".py") rmSync(join(dirname(entry.file), "__pycache__"), { recursive: true, force: true });
  }
  return bad;
}

/** Python's `Path.resolve()`: links followed, a missing path made absolute. */
function resolvePath(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return resolve(path);
  }
}

/** Python's ordering of strings: by code point. */
function byCodePoint(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = (x[i]?.codePointAt(0) ?? 0) - (y[i]?.codePointAt(0) ?? 0);
    if (d !== 0) return d;
  }
  return x.length - y.length;
}

/** Python's `PurePath.suffix`: the last dot's part of the name, none for a name that only starts with one. */
function suffix(path: string): string {
  const name = basename(path);
  const i = name.lastIndexOf(".");
  return i > 0 ? name.slice(i) : "";
}

/** Python's `repr` of a list of strings. */
const reprList = (xs: string[]) => `[${xs.map(pyRepr).join(", ")}]`;

/**
 * The lock and the backups of one run. `enter()` takes them (and the signal handlers); `exit()`
 * restores every file, checks it, and releases the lock. `withPlanting` does both around a body.
 */
export class Planting {
  readonly files: string[];
  readonly lock: string;
  manifest: Manifest = { pid: process.pid, backups: "", files: [] };
  /** The signal that interrupted the run, if one did. */
  interrupted: string | null = null;
  /** Called on a signal, to stop what is running (a check). */
  onInterrupt: (() => void) | null = null;
  private readonly handler = (signal: NodeJS.Signals) => {
    this.interrupted = signal;
    this.onInterrupt?.();
  };

  constructor(
    readonly root: string,
    files: string[],
  ) {
    this.files = [...new Set(files.map((f) => resolvePath(join(root, f))))].sort(byCodePoint);
    this.lock = join(root, LOCK);
  }

  enter(): this {
    const held = readLock(this.root);
    if (held !== null && alive(held.pid) && held.pid !== process.pid) {
      throw new PlantError(`another planting run (pid ${held.pid}) holds ${LOCK}; wait for it, or stop it`);
    }
    if (held !== null && !alive(held.pid)) {
      const bad = restoreFrom(held);
      if (bad.length > 0) throw new PlantError(`a stale ${LOCK} could not restore: ${reprList(bad)}`);
    }
    const backups = mkdtempSync(join(tmpdir(), "plant-"));
    this.manifest = { pid: process.pid, backups, files: [] };
    this.files.forEach((f, i) => {
      const b = join(backups, `${i}${suffix(f)}`);
      copyFileSync(f, b);
      this.manifest.files.push({ file: f, backup: b });
    });
    mkdirSync(dirname(this.lock), { recursive: true });
    writeFileSync(this.lock, pyJson(this.manifest));
    process.on("SIGINT", this.handler);
    process.on("SIGTERM", this.handler);
    return this;
  }

  /** Throws `Interrupted` if a signal came. */
  checkInterrupted(): void {
    if (this.interrupted !== null) throw new Interrupted(`signal ${this.interrupted}`);
  }

  restore(): void {
    const bad = restoreFrom(this.manifest);
    if (bad.length > 0) throw new PlantError(`restored files differ from their backups: ${reprList(bad)}`);
  }

  exit(): void {
    let restored = false;
    try {
      this.restore();
      restored = true;
    } finally {
      process.off("SIGINT", this.handler);
      process.off("SIGTERM", this.handler);
      rmSync(this.lock, { force: true });
      // The backups go once every file is back; a failed restore keeps them for a hand repair. (They
      // were never removed, and with merge_queue's fixtures filled /tmp's inodes, B57.)
      if (restored && this.manifest.backups !== "") rmSync(this.manifest.backups, { recursive: true, force: true });
    }
  }
}

/** Runs `body` inside a planting of `files`: every file restored and checked after, however it ends. */
export async function withPlanting<T>(root: string, files: string[], body: (p: Planting) => Promise<T>): Promise<T> {
  const planting = new Planting(root, files).enter();
  try {
    return await body(planting);
  } finally {
    planting.exit();
  }
}

/** Puts a plant's edits in; each `old` must occur exactly once in its file. */
export function apply(root: string, edits: Edit[]): void {
  for (const e of edits) {
    const f = join(root, e.file);
    const text = readText(f);
    const n = count(text, e.old);
    if (n !== 1) throw new PlantError(`${e.file}: the text to plant over occurs ${n} times, not once: ${reprHead(e.old, 60)}`);
    writeFileSync(f, text.split(e.old).join(e.new));
  }
}

/** Before planting anything: every file exists and every `old` occurs once. */
export function checkAllOnce(root: string, plants: Plant[]): void {
  for (const p of plants) {
    for (const e of p.edits) {
      const f = join(root, e.file);
      if (!existsSync(f)) throw new PlantError(`${p.name}: no file ${e.file}`);
      const n = count(readText(f), e.old);
      if (n !== 1) throw new PlantError(`${p.name}: ${e.file}: the text occurs ${n} times, not once: ${reprHead(e.old, 60)}`);
    }
  }
}

export type CheckRun = { status: number | null; stdout: string; stderr: string };

export function caught(proc: CheckRun, caughtIf: string | null | undefined): boolean {
  const out = proc.stdout + proc.stderr;
  if (caughtIf) return new RegExp(caughtIf).test(out);
  return proc.status !== 0;
}

/** Output as Python's text mode reads it: UTF-8, with `\r\n` and `\r` as `\n`. */
const text = (chunks: Buffer[]) => Buffer.concat(chunks).toString("utf8").replace(/\r\n?/g, "\n");

/** A check, through the shell in `root`, its output captured; a signal to the planting kills it (SIGKILL, as Python's `subprocess.run` does). */
function runCheck(cmd: string, root: string, planting: Planting): Promise<CheckRun> {
  return new Promise((done, fail) => {
    const child = spawn("/bin/sh", ["-c", cmd], { cwd: root, stdio: ["inherit", "pipe", "pipe"] });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout.on("data", (b: Buffer) => out.push(b));
    child.stderr.on("data", (b: Buffer) => err.push(b));
    planting.onInterrupt = () => child.kill("SIGKILL");
    child.on("error", fail);
    child.on("close", (status) => {
      planting.onInterrupt = null;
      done({ status, stdout: text(out), stderr: text(err) });
    });
  });
}

export type Result = [name: string, caught: boolean, tail: string];

/** Plants each of `spec`'s plants in turn; returns `[name, caught, tail of output]` for each. */
export async function run(root: string, spec: Spec, only: string | null = null, out: (line: string) => void = (l) => writeOut(`${l}\n`)): Promise<Result[]> {
  const plants = spec.plants.filter((p) => only === null || p.name === only);
  if (plants.length === 0) throw new PlantError(`no plant named ${only === null ? "None" : pyRepr(only)}`);
  checkAllOnce(root, plants);
  const files = plants.flatMap((p) => p.edits.map((e) => e.file));
  const results: Result[] = [];
  await withPlanting(root, files, async (planting) => {
    for (const p of plants) {
      planting.checkInterrupted();
      planting.restore();
      apply(root, p.edits);
      const cmd = "check" in p ? p.check : spec.check;
      const proc = await runCheck(cmd as string, root, planting);
      planting.checkInterrupted();
      const ok = caught(proc, "caught_if" in p ? p.caught_if : spec.caught_if);
      const tail = splitLines(pyStrip(proc.stdout + proc.stderr))
        .slice(-3)
        .join("\n");
      results.push([p.name, ok, tail]);
      out(`${ok ? "caught  " : "SURVIVED"} ${p.name}`);
      if (!ok) out(`    ${tail.replaceAll("\n", "\n    ")}`);
    }
  });
  out("restored: every file matches its backup");
  return results;
}

/** `--restore`: puts back the files of a killed run; returns the line to print. */
export function restoreKilled(root: string): string {
  const held = readLock(root);
  if (held === null) return "nothing to restore";
  if (alive(held.pid)) throw new PlantError(`pid ${held.pid} is still planting`);
  const bad = restoreFrom(held);
  if (bad.length > 0) throw new PlantError(`still differ: ${reprList(bad)}`);
  unlinkSync(join(root, LOCK));
  return `restored ${held.files.length} files`;
}
