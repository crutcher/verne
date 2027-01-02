#!/usr/bin/env bun
/**
 * Every crate has tests (#1189, docs/CRATES.md "Tests"). A crate (a package with a `rattle_library` or
 * `rattle_binary` and a `src/`) has tests when one of these holds:
 *
 * - it is a test package itself: named `tests` or `laws`, or under `tests/conformance`;
 * - it has its own: a `rattle_test` target, and a `#[test]` in its `src/`;
 * - a package is dedicated to them: `NAME/tests`, `NAME/laws`, or one named in `HOMES`;
 * - it has no code (no `fn` in its `src/`): a crate of lemmas, checked by its proofs.
 *
 * A crate without tests yet is listed in `PENDING`, with the issue that adds them; a listed crate that
 * has tests is reported too, so the list only shrinks. The crates and their files are `lib/repo.ts`'s:
 * tracked files only.
 *
 *     bun tools/typescript/src/crate_tests.ts
 */
import { crates, read } from "../lib/repo.ts";

/** Crates whose tests live in a package of another name. */
export const HOMES: Record<string, string> = {
  "crates/rattle/bench/tests/host": "crates/rattle/bench/tests/host", // a test program: its sh_test runs it
  "crates/verne/cli/batch": "crates/verne/cli/batch", // its sh_test runs it beside `verne`
  "crates/verne/orders": "crates/verne/orders/command", // the command's examples run the search
  "crates/verne/syntax": "crates/verne/syntax/matchers", // the parser's unit tests (and the lexer's)
};

/** Crates without tests yet (#1189). */
export const PENDING: string[] = [
];

/** A crate as this check reads it: its package, its BUILD.bazel, and its `src/` files' text, joined. */
export type Pkg = { pkg: string; build: string; src: string };

/** Whether `pkg` is a test package itself. */
export function isTestPackage(pkg: string): boolean {
  return /(^|\/)(tests|laws)$/.test(pkg) || pkg.startsWith("tests/conformance/");
}

/** Whether a crate has its own tests: a `rattle_test` target, and a `#[test]` in its source. */
export function hasOwnTests(build: string, src: string): boolean {
  // A `#[test]` in a doc comment (an example) is no test.
  const code = src.split("\n").filter((l) => !/^\s*\/\/[\/!]/.test(l)).join("\n");
  return build.includes("rattle_test(") && /^\s*#\[test\]/m.test(code);
}

/** Why `pkg` has tests, or null. `pkgs` is every crate's path. */
export function testedBy(p: Pkg, pkgs: Set<string>): string | null {
  if (isTestPackage(p.pkg)) return "a test package";
  if (!/\bfn\s+\w+/.test(p.src)) return "no code: lemmas only";
  if (hasOwnTests(p.build, p.src)) return "its own";
  for (const home of [`${p.pkg}/tests`, `${p.pkg}/laws`, HOMES[p.pkg]]) if (home && pkgs.has(home)) return home;
  return null;
}

export function main(): number {
  const all: Pkg[] = crates().map((c) => ({ pkg: c.pkg, build: c.build, src: c.files.map(read).join("") }));
  const pkgs = new Set(all.map((p) => p.pkg));
  let bad = 0;
  for (const p of all) {
    const why = testedBy(p, pkgs);
    const pending = PENDING.includes(p.pkg);
    if (why === null && !pending) {
      console.log(`${p.pkg}: no tests (its own #[test]s, or NAME/tests or NAME/laws): docs/CRATES.md, "Tests"`);
      bad++;
    } else if (why !== null && pending) {
      console.log(`${p.pkg}: has tests (${why}); take it off crate_tests.ts's PENDING`);
      bad++;
    }
  }
  for (const p of PENDING) if (!pkgs.has(p)) { console.log(`${p}: in PENDING, but no such crate`); bad++; }
  if (bad === 0) console.log(`${all.length - PENDING.length} of ${all.length} crates have tests; ${PENDING.length} pending (#1189)`);
  return bad === 0 ? 0 : 1;
}

if (import.meta.main) process.exit(main());
