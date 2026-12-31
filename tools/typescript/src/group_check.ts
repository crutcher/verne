#!/usr/bin/env bun
/**
 * Checks the crate groups' two rules (#770, #778; ported from `tools/python/group_check.py`, #829).
 *
 *     bun tools/typescript/src/group_check.ts          each rule's breaks; exits 1 if any isn't an exception
 *
 * - **Order:** a crate depends only on crates of its own group or of a group before it, in the order
 *   rattle, math, util, verne.
 * - **Generic:** a crate of `rattle` or `math` holds no Julia or Verne specifics. What can be read off
 *   the files is checked: no `.rt`, `.antt`, `.md`, `.py` or `BUILD.bazel` file of the crate mentions
 *   Julia or Verne.
 *
 * A crate's group is the directory it sits in, `crates/GROUP/NAME`; while a crate is still at
 * `crates/NAME`, its section of `crates/README.md` (`## GROUP`, then a link to it). The breaks known
 * today are listed in `group_check_exceptions.txt`, beside this file, each with the layer of #778 that
 * removes it; a break that isn't listed fails, and so does a listed one that no longer breaks, so the
 * list only shrinks.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { crateDirs } from "../lib/crate_dirs.ts";
import { pySuffix as suffix } from "../lib/pyrepr.ts";
import { comparePaths, ROOT, SPACE, splitLines, WORD } from "../lib/toolkit.ts";

export const GROUPS = ["rattle", "math", "util", "verne"];
const GENERIC = new Set(["rattle", "math"]);
export const EXCEPTIONS = join(import.meta.dir, "group_check_exceptions.txt");
/** Python's `\b(Julia|Verne|verne)\b`, whose `\b` knows Unicode letters. */
const MENTION = new RegExp(`(?<!${WORD})(?:Julia|Verne|verne)(?!${WORD})`, "u");
const SUFFIXES = new Set([".rt", ".antt", ".md", ".py"]);

/** A pair of names, as a set's key. */
type Pair = [string, string];
const key = ([a, b]: Pair) => `${a}\u0000${b}`;
const unkey = (k: string): Pair => k.split("\u0000") as Pair;
/** Python's ordering of tuples of strings (code point by code point, as JavaScript's `<` on these). */
const comparePairs = ([a, b]: Pair, [c, d]: Pair) => (a < c ? -1 : a > c ? 1 : b < d ? -1 : b > d ? 1 : 0);
const sortedPairs = (keys: Iterable<string>) => [...keys].map(unkey).sort(comparePairs);
const minus = (a: Set<string>, b: Set<string>) => new Set([...a].filter((x) => !b.has(x)));

const HEADING = new RegExp(`^## (${WORD}+)${SPACE}*$`, "u");
const LINK = new RegExp(String.raw`\[(${WORD}+)\]\(\1/?\)`, "gu");

/** Group by crate name, from `crates/README.md`'s sections. */
export function readmeGroups(text: string): Map<string, string> {
  const out = new Map<string, string>();
  let group: string | null = null;
  for (const line of splitLines(text)) {
    const m = HEADING.exec(line);
    if (m) {
      const g = m[1] ?? "";
      group = GROUPS.includes(g) ? g : null;
      continue;
    }
    if (group) for (const l of line.matchAll(LINK)) out.set(l[1] ?? "", group);
  }
  return out;
}

/** Each crate's group: its directory's, or the README's while it is still flat. */
export function groups(dirs: Map<string, string>, readmeText: string): Map<string, string> {
  const listed = readmeGroups(readmeText);
  const out = new Map<string, string>();
  for (const [name, path] of dirs) {
    const parts = path.split("/").filter(Boolean);
    const g = parts[1] ?? "";
    if (parts.length === 3 && GROUPS.includes(g)) out.set(name, g);
    else if (listed.has(name)) out.set(name, listed.get(name) ?? "");
  }
  return out;
}

/** The top-level crate a package belongs to, if any. */
export function owner(pkg: string, dirs: Map<string, string>): string | null {
  for (const [name, path] of dirs) if (pkg === path || pkg.startsWith(path + "/")) return name;
  return null;
}

/** Every file under `dir` (not following linked directories, as Python's `rglob`), in Python's path order. */
function files(dir: string): string[] {
  const out: string[] = [];
  const visit = (d: string) => {
    let entries;
    try {
      entries = readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const p = join(d, e.name);
      if (e.isDirectory()) visit(p);
      else if (e.isFile() || (e.isSymbolicLink() && statSync(p, { throwIfNoEntry: false })?.isFile())) out.push(p);
    }
  };
  visit(dir);
  return out.sort(comparePaths);
}

const LABEL = new RegExp(String.raw`"//(crates/(?:${WORD}|/)+)(?::(?:${WORD}|[.-])+)?"`, "gu");

/** Each crate's dependencies on other crates, from its packages' BUILD.bazel files. */
export function dependencies(dirs: Map<string, string>, root: string = ROOT): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const name of dirs.keys()) out.set(name, new Set());
  for (const [name, path] of dirs) {
    for (const build of files(join(root, path)).filter((f) => f.endsWith("/BUILD.bazel"))) {
      for (const m of readFileSync(build, "utf8").matchAll(LABEL)) {
        const dep = owner(m[1] ?? "", dirs);
        if (dep && dep !== name) out.get(name)?.add(dep);
      }
    }
  }
  return out;
}

export function orderBreaks(deps: Map<string, Set<string>>, groupOf: Map<string, string>): Pair[] {
  const rank = (g: string | undefined) => GROUPS.indexOf(g ?? "");
  const out: Pair[] = [];
  for (const [a, bs] of deps) {
    for (const b of bs) if (groupOf.has(a) && groupOf.has(b) && rank(groupOf.get(b)) > rank(groupOf.get(a))) out.push([a, b]);
  }
  return out.sort(comparePairs);
}

/** Each generic crate's files that mention Julia or Verne: (crate, path within it). */
export function mentions(dirs: Map<string, string>, groupOf: Map<string, string>, root: string = ROOT): Pair[] {
  const out: Pair[] = [];
  for (const [name, path] of [...dirs].sort(comparePairs)) {
    if (!GENERIC.has(groupOf.get(name) ?? "")) continue;
    const base = join(root, path);
    for (const f of files(base)) {
      const fname = f.slice(f.lastIndexOf("/") + 1);
      if ((SUFFIXES.has(suffix(fname)) || fname === "BUILD.bazel") && MENTION.test(readFileSync(f, "utf8"))) {
        out.push([name, f.slice(base.length + 1)]);
      }
    }
  }
  return out;
}

/** Python's `repr` of a string, as the error names a line it can't read. */
function repr(s: string): string {
  const q = s.includes("'") && !s.includes('"') ? '"' : "'";
  const body = [...s]
    .map((c) => {
      if (c === "\\" || c === q) return "\\" + c;
      if (c === "\n") return "\\n";
      if (c === "\r") return "\\r";
      if (c === "\t") return "\\t";
      const cp = c.codePointAt(0) ?? 0;
      return cp < 0x20 || cp === 0x7f ? `\\x${cp.toString(16).padStart(2, "0")}` : c;
    })
    .join("");
  return q + body + q;
}

const FIELDS = new RegExp(`${SPACE}+`, "u");

/** The listed breaks: `dep A B` and `generic CRATE PATH` lines, each with a reason after `#`. */
export function exceptions(text: string): [Set<string>, Set<string>] {
  const deps = new Set<string>();
  const generic = new Set<string>();
  for (const line of splitLines(text)) {
    const body = (line.split("#")[0] ?? "").split(FIELDS).filter(Boolean);
    if (body.length === 0) continue;
    if (body[0] === "dep" && body.length === 3) deps.add(key([body[1] ?? "", body[2] ?? ""]));
    else if (body[0] === "generic" && body.length === 3) generic.add(key([body[1] ?? "", body[2] ?? ""]));
    else throw new Error(`group_check_exceptions.txt: can't read ${repr(line)}`);
  }
  return [deps, generic];
}

/** The problems, as lines: crates in no group, unlisted breaks, and listed exceptions that no longer break. */
export function problems(
  dirs: Map<string, string>,
  readmeText: string,
  deps: Map<string, Set<string>>,
  foundMentions: Pair[],
  listed: [Set<string>, Set<string>],
): string[] {
  const groupOf = groups(dirs, readmeText);
  const out = [...dirs.keys()].sort().filter((n) => !groupOf.has(n)).map((n) => `${n}: no group (crates/README.md lists it under none)`);
  const [allowedDeps, allowedGeneric] = listed;
  const breaks = new Set(orderBreaks(deps, groupOf).map(key));
  for (const [a, b] of sortedPairs(minus(breaks, allowedDeps))) out.push(`${a} (${groupOf.get(a)}) depends on ${b} (${groupOf.get(b)}), a later group`);
  for (const [a, b] of sortedPairs(minus(allowedDeps, breaks))) out.push(`exception \`dep ${a} ${b}\` no longer breaks the order: remove it`);
  const found = new Set(foundMentions.map(key));
  for (const [c, p] of sortedPairs(minus(found, allowedGeneric))) out.push(`${c}/${p}: a ${groupOf.get(c)} crate's file mentions Julia or Verne`);
  for (const [c, p] of sortedPairs(minus(allowedGeneric, found))) out.push(`exception \`generic ${c} ${p}\` no longer mentions Julia or Verne: remove it`);
  return out;
}

export function main(): number {
  const dirs = crateDirs();
  const readme = readFileSync(join(ROOT, "crates/README.md"), "utf8");
  const groupOf = groups(dirs, readme);
  let listed: [Set<string>, Set<string>];
  try {
    listed = exceptions(readFileSync(EXCEPTIONS, "utf8"));
  } catch (e) {
    console.error(`error: ${(e as Error).message}`);
    return 1;
  }
  const found = problems(dirs, readme, dependencies(dirs), mentions(dirs, groupOf), listed);
  for (const p of found) console.log(p);
  console.log(`${dirs.size} crates in ${new Set(groupOf.values()).size} groups; ${listed[0].size} order and ${listed[1].size} generic exceptions left (#778)`);
  return found.length ? 1 : 0;
}

if (import.meta.main) process.exit(main());
