#!/usr/bin/env bun
/**
 * Pinned stdlib sources (#2355, layer 5): the packages of Julia's stdlib that verne loads, each a copy of
 * the reference Julia's own, byte for byte.
 *
 *     bun tools/typescript/src/stdlib.ts                  list the pinned packages and their files
 *     bun tools/typescript/src/stdlib.ts add PKG...       copy each package from the reference Julia's
 *                                                         `share/julia/stdlib/vX.Y/PKG` (needs it)
 *     bun tools/typescript/src/stdlib.ts --check          check every pinned file against the reference
 *                                                         Julia's, and that nothing of the pinned parts
 *                                                         is missing (needs it)
 *
 * The copies are `crates/verne/cli/stdlib/PKG/`: of each package, `Project.toml`, its licence when it has
 * one (`LICENSE.md`), and every file under `src/`. Its docs and tests are not pinned. The copies are rc1's
 * text, not transcriptions: `--check` fails on any byte that differs, on a pinned file rc1 lacks, and on
 * a file of the pinned parts that rc1 has and the copy doesn't. `require` (layer 6) loads
 * `PKG/src/PKG.jl` from them.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { spawnSync } from "node:child_process";
import { byCodePoint, ROOT } from "../lib/toolkit.ts";
import { cratePath } from "../lib/crate_dirs.ts";

export const STDLIB_DIR = `${cratePath("cli")}/stdlib`;

/** The parts of a package that are pinned: these files at its top, and all of `src/`. */
export const TOP_FILES = ["Project.toml", "LICENSE.md"];
export const TREES = ["src"];

/** Every file under `dir`, by its path from `dir`, sorted. */
export function filesUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) out.push(relative(dir, p));
    }
  };
  walk(dir);
  return out.sort(byCodePoint);
}

/** The pinned parts of the package at `pkg`: its top files that exist, and every file of its trees. */
export function pinnedParts(pkg: string): string[] {
  const out = TOP_FILES.filter((f) => existsSync(join(pkg, f)));
  for (const t of TREES) out.push(...filesUnder(join(pkg, t)).map((f) => join(t, f)));
  return out.sort(byCodePoint);
}

/** The pinned packages, sorted. */
export function packages(root: string = ROOT): string[] {
  const dir = join(root, STDLIB_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort(byCodePoint);
}

/**
 * What differs between a pinned copy `ours` and rc1's package `theirs` (directories): each pinned file
 * that rc1 lacks or has otherwise, and each file of the pinned parts that rc1 has and the copy lacks.
 */
export function differences(name: string, ours: string, theirs: string): string[] {
  const problems: string[] = [];
  const have = new Set(filesUnder(ours));
  for (const f of [...have].sort(byCodePoint)) {
    const at = `${STDLIB_DIR}/${name}/${f}`;
    if (!pinnedParts(ours).includes(f)) {
      problems.push(`${at}: not a pinned part of a package (${[...TOP_FILES, ...TREES.map((t) => `${t}/`)].join(", ")})`);
      continue;
    }
    const want = join(theirs, f);
    if (!existsSync(want)) {
      problems.push(`${at}: the reference Julia's ${name} has no ${f}`);
    } else if (!readFileSync(join(ours, f)).equals(readFileSync(want))) {
      problems.push(`${at}: differs from the reference Julia's (rerun \`stdlib.ts add ${name}\`)`);
    }
  }
  for (const f of pinnedParts(theirs)) {
    if (!have.has(f)) problems.push(`${STDLIB_DIR}/${name}/${f}: missing; the reference Julia's ${name} has it (rerun \`stdlib.ts add ${name}\`)`);
  }
  return problems;
}

/** The reference Julia's stdlib directory, `share/julia/stdlib/vX.Y`, from `julia_probe.sh --bindir`. */
export function rc1Stdlib(): string | null {
  const r = spawnSync(join(ROOT, "tools/shell/julia_probe.sh"), ["--bindir"], { encoding: "utf8" });
  if (r.status !== 0) return null;
  const top = join(dirname(r.stdout.trim()), "share/julia/stdlib");
  if (!existsSync(top)) return null;
  const versions = readdirSync(top).filter((v) => /^v\d+\.\d+$/.test(v));
  return versions.length === 1 ? join(top, versions[0] as string) : null;
}

/** Copies package `name`'s pinned parts from rc1's stdlib `from` into `root`'s copies. */
export function add(name: string, from: string, root: string = ROOT): number {
  const src = join(from, name);
  if (!existsSync(join(src, "src", `${name}.jl`))) throw new Error(`the reference Julia's stdlib has no package ${name} (no src/${name}.jl)`);
  const parts = pinnedParts(src);
  for (const f of parts) {
    const to = join(root, STDLIB_DIR, name, f);
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(join(src, f), to);
  }
  return parts.length;
}

function main(args: string[]): number {
  if (args.length === 0) {
    for (const p of packages()) {
      const files = filesUnder(join(ROOT, STDLIB_DIR, p));
      const bytes = files.reduce((n, f) => n + statSync(join(ROOT, STDLIB_DIR, p, f)).size, 0);
      console.log(`${p}\t${files.length} files\t${bytes} bytes`);
    }
    return 0;
  }
  const from = rc1Stdlib();
  if (from === null) {
    console.error("stdlib.ts: the reference Julia isn't installed (tools/shell/julia_probe.sh)");
    return 2;
  }
  if (args[0] === "add" && args.length >= 2) {
    for (const name of args.slice(1)) {
      try {
        console.log(`${name}: ${add(name, from)} files`);
      } catch (e) {
        console.error(`stdlib.ts add: ${(e as Error).message}`);
        return 1;
      }
    }
    return 0;
  }
  if (args.length === 1 && args[0] === "--check") {
    const problems: string[] = [];
    const names = packages();
    for (const name of names) {
      const theirs = join(from, name);
      if (!existsSync(theirs)) {
        problems.push(`${STDLIB_DIR}/${name}: the reference Julia's stdlib has no package ${name}`);
        continue;
      }
      problems.push(...differences(name, join(ROOT, STDLIB_DIR, name), theirs));
    }
    for (const p of problems) console.error(p);
    if (problems.length > 0) return 1;
    console.log(`stdlib.ts --check: ${names.length} packages, each byte for byte the reference Julia's`);
    return 0;
  }
  console.error("usage: stdlib.ts [add PKG... | --check]");
  return 2;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
