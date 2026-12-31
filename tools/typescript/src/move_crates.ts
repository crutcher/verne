#!/usr/bin/env bun
/**
 * Moves crates into a group's directory, and every reference with them (#778; ported from Python, #829).
 *
 *     bun tools/typescript/src/move_crates.ts GROUP NAME...     git mv crates/NAME to crates/GROUP/NAME, and rewrite
 *
 * For each crate: `git mv` its directory; rewrite every path and Bazel label naming it (`crates/NAME`,
 * `//crates/NAME`) in the repository's tracked text files; and recompute every relative Markdown link
 * whose file or target moved, from where each is before the move to where it is after. The tools
 * themselves find crates through `crate_dirs` (`lib/crate_dirs.ts`, `tools/python/crate_dirs.py`), so
 * they need no rewriting; the Python tools' tests hold sample layouts as data, and are left alone. AnTT
 * module names come from the Bazel target, not the directory, so no proof changes.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, posix } from "node:path";
import { pySuffix as suffix } from "../lib/pyrepr.ts";
import { isDir, ROOT, SPACE, WORD } from "../lib/toolkit.ts";
import { tracked } from "../lib/repo.ts";

/** The file kinds rewritten, by suffix, as Python's `Path.suffix` gives it; and by whole name. */
const TEXT = new Set([".md", ".rt", ".antt", ".py", ".sh", ".jl", ".bazel", ".bzl", ".txt", ".json", ".toml", ".yml", ".yaml", ".bazelrc"]);
const NAMES = new Set(["BUILD.bazel", "MODULE.bazel", ".bazelignore"]);

/** Python's `[^…\s]`, with its Unicode whitespace. */
const notSpace = (extra: string) => `[^${extra}${SPACE.slice(1, -1)}]`;
const LINK = new RegExp(`(\\]\\()(${notSpace(")#")}+)((?:#${notSpace(")")}*)?\\))`, "gu");

/** A move: each crate's directory before, and after (relative, POSIX). */
export type Moves = Map<string, string>;

/** Python's `os.path.normpath` on a relative POSIX path: no trailing `/`, `.` for nothing. */
function normpath(p: string): string {
  const n = posix.normalize(p).replace(/(.)\/+$/, "$1");
  return n === "./" ? "." : n;
}

/** Python's `os.path.relpath(path, start)` for two paths relative to the same directory. */
function relpath(path: string, start: string): string {
  return posix.relative(posix.join("/r", start), posix.join("/r", path)) || ".";
}

/** Python's `PurePosixPath(p).parent`, as text. */
const parent = (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : ".");

/** Where a repository path (relative, POSIX) is after the moves. */
export function moved(path: string, moves: Moves): string {
  for (const [from, to] of moves) {
    if (path === from) return to;
    if (path.startsWith(from + "/")) return to + path.slice(from.length);
  }
  return path;
}

/** `text`, a Markdown file that was at `oldFile`, its relative links rewritten for the moves. */
export function relink(text: string, oldFile: string, moves: Moves): string {
  const newFile = moved(oldFile, moves);
  return text.replace(LINK, (all: string, open: string, target: string, close: string) => {
    if (/^[a-z]+:|^\//.test(target)) return all;
    const oldTarget = normpath(posix.join(parent(oldFile), target));
    if (oldTarget === ".." || oldTarget.startsWith("../")) return all;
    const newTarget = moved(oldTarget, moves);
    if (newFile === oldFile && newTarget === oldTarget) return all;
    let rel = relpath(newTarget, parent(newFile));
    if (target.endsWith("/") && !rel.endsWith("/")) rel += "/";
    return open + rel + close;
  });
}

/** `text` with each `crates/NAME` path or label of the named crates under `crates/GROUP/`. */
export function rename(text: string, names: string[], group: string): string {
  // A path or label at a word's start, or under `bazel-bin/`; not inside another path (`tests/crates/x`).
  const alternatives = [...names].sort().join("|");
  const pattern = new RegExp(
    `(?:(?<=bazel-bin/)|(?<!(?:${WORD}|[/.-])))(//)?crates/(${alternatives})(?=(?:[/:"'\`)\\],.;]|${SPACE})|$)`,
    "gu",
  );
  return text.replace(pattern, (_all: string, slashes: string | undefined, name: string) => `${slashes ?? ""}crates/${group}/${name}`);
}

/** Whether a tracked file is one the move rewrites: a text kind, and not a Python tool's test (data). */
export function rewritten(path: string): boolean {
  const name = path.slice(path.lastIndexOf("/") + 1);
  if (parent(path) === "tools/python" && name.endsWith("_test.py")) return false;
  return TEXT.has(suffix(name)) || NAMES.has(name);
}

/** A file's text as Python's `read_text()` gives it (UTF-8, universal newlines), or null if it isn't UTF-8. */
function readText(path: string): string | null {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(path)).replace(/\r\n?/g, "\n");
  } catch {
    return null;
  }
}

const USAGE = "bun tools/typescript/src/move_crates.ts GROUP NAME...     git mv crates/NAME to crates/GROUP/NAME, and rewrite";

export function main(argv: string[]): number {
  if (argv.length < 2) {
    console.error(USAGE);
    return 2;
  }
  const [group = "", ...names] = argv;
  const moves: Moves = new Map(names.map((n) => [`crates/${n}`, `crates/${group}/${n}`]));
  for (const from of moves.keys()) {
    if (!isDir(join(ROOT, from))) {
      console.error(`error: ${from} isn't a directory`);
      return 1;
    }
  }
  const texts = new Map<string, string>();
  for (const f of tracked()) {
    if (!rewritten(f)) continue;
    const text = readText(join(ROOT, f));
    if (text !== null) texts.set(f, text);
  }
  mkdirSync(join(ROOT, "crates", group), { recursive: true });
  for (const [from, to] of moves) {
    const mv = spawnSync("git", ["mv", from, to], { cwd: ROOT, encoding: "utf8" });
    if (mv.status !== 0) {
      console.error(`error: git mv ${from} ${to}: ${mv.stderr.trim()}`);
      return 1;
    }
  }
  let changed = 0;
  for (const [path, text] of texts) {
    let next = rename(text, names, group);
    if (suffix(path.slice(path.lastIndexOf("/") + 1)) === ".md") next = relink(next, path, moves);
    if (next !== text) {
      writeFileSync(join(ROOT, moved(path, moves)), next);
      changed += 1;
    }
  }
  console.log(`moved ${moves.size} crates into crates/${group}/; rewrote ${changed} files`);
  return 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
