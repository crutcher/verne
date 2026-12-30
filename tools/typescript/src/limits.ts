#!/usr/bin/env bun
/**
 * Every proved crate limits what its functions may do (#950, docs/CRATES.md "Marks"): a
 * `specs/Allows.antt` (Rattle's module limit), listed in `specs/Lib.antt`, whose crate-wide row (`""`)
 * is `no_more`, `heap_aborts`, `fallible_allocations` or `allocations`. A row may be `unrestricted`
 * only for a test module (one its source declares `#[cfg(test)] mod NAME`), or for a host in `HOSTS`,
 * with its reason. Test packages and unproved crates (drivers) are left out. The crates, their files
 * and their test modules are `lib/repo.ts`'s: tracked files only.
 *
 *     bun tools/typescript/src/limits.ts
 */
import { crates, isTracked, read, testModules } from "../lib/repo.ts";
import { isTestPackage } from "./crate_tests.ts";

/** Functions that may do anything, by crate: the hosts at the system's edge (ADR 0002). */
export const HOSTS: Record<string, Record<string, string>> = {
  "crates/rattle/bench": { host: "reads the clock, the arguments and a file, and writes the report" },
  "crates/rattle/bench/tests/host": { "impl-Suite-for-Sleeps::run": "its benchmarks sleep" },
  "crates/rattle/fuzz": { host: "reads the clock, the arguments and files, and writes" },
  "crates/verne/cli": { interpret_deep: "starts a thread for its 1 GiB stack", interpret_deep_with: "starts a thread for its 1 GiB stack, as interpret_deep does (#3230)" },
  "crates/verne/cli/verne": {
    dev_mode: "reads VERNE_DEV, the development mode's switch (#2879)",
    dev_note: "writes the development mode's lines (#2879), by the functions below",
    registry_row: "reads the embedded refusal registry, a crate of constants with no limits of its own (#2879)",
    statement_at: "reads the file a failed run's report names, for the development mode (#2879)",
    home_tags: "reads the file system and HOME", "impl-Teller-for-Writes::tell": "writes the session's own output, and exits if a write fails", "impl-Teller-for-Writes::reply": "writes the output as the program runs, and gives a failed write back to it (#3370)", perform: "runs the program, which the binding writes", serving: "reads each file the program includes (#2355)", is_dir: "reads the file system: whether a runfiles stdlib is there (#2967)", stdlib_dir: "reads VERNE_STDLIB and RUNFILES_DIR, and the runfiles beside argv[0] (#2355, #2967)" },
  "tests/driver": { read_all: "reads standard input", write_all: "writes to standard output" },
};

const BOUNDED = new Set(["no_more", "heap_aborts", "fallible_allocations", "allocations"]);

export type Row = { path: string; allowance: string };

/** The rows of an `allowances` table. */
export function rows(text: string): Row[] {
  return [...text.matchAll(/\(\s*"([^"]*)"\s*,\s*([a-z_]+)\s*\)/g)].map((m) => ({ path: m[1] ?? "", allowance: m[2] ?? "" }));
}

/** What is wrong with a crate's table, or none. `tests` are its test modules' paths. */
export function problems(pkg: string, table: string | null, lib: string | null, tests: Set<string> = new Set()): string[] {
  if (table === null) return [`${pkg}: no specs/Allows.antt (docs/CRATES.md, "Marks")`];
  const out: string[] = [];
  if (lib === null || !/^pub mod Allows$/m.test(lib)) out.push(`${pkg}: specs/Lib.antt doesn't list Allows (pub mod Allows)`);
  const rs = rows(table);
  const top = rs.find((r) => r.path === "");
  if (!top) out.push(`${pkg}: no crate-wide row ("")`);
  else if (!BOUNDED.has(top.allowance)) out.push(`${pkg}: the crate-wide row is ${top.allowance}, not a bound`);
  for (const r of rs) {
    if (r.path === "" || r.allowance !== "unrestricted") continue;
    if (!tests.has(r.path) && !(HOSTS[pkg] ?? {})[r.path]) out.push(`${pkg}: ${r.path} is unrestricted, but is no test module and no host in limits.ts's HOSTS`);
  }
  return out;
}

export function main(): number {
  let checked = 0;
  const bad: string[] = [];
  for (const p of crates()) {
    if (isTestPackage(p.pkg) || /proved = False/.test(p.build)) continue;
    checked++;
    // An untracked spec doesn't count: it is reported missing.
    const spec = (name: string) => (isTracked(`${p.pkg}/specs/${name}`) ? read(`${p.pkg}/specs/${name}`) : null);
    bad.push(...problems(p.pkg, spec("Allows.antt"), spec("Lib.antt"), testModules(p)));
  }
  for (const b of bad) console.log(b);
  if (bad.length === 0) console.log(`${checked} proved crates limit what their functions may do`);
  return bad.length === 0 ? 0 : 1;
}

if (import.meta.main) process.exit(main());
