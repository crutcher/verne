#!/usr/bin/env bun
/**
 * No `.antt` or `.rt` file defines one top-level name twice (#4454). Git can merge two copies of a
 * definition without a conflict (31 December: three records of `lower/proofs/Invariants.antt`), and only
 * the build says so, much later. `declarations` (lib/merge_queue.ts) reads the names, also for
 * `merge_queue.ts precheck`, which looks only at the names that a batch's added lines define at the left
 * margin. All files are read, tracked or new, which takes a few seconds.
 *
 *     bun tools/typescript/src/defined_twice.ts [FILE...]
 */
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { declarations } from "../lib/merge_queue.ts";

/** Each name of a file that has two definitions or more. */
export function problems(path: string, text: string): string[] {
  return [...declarations(text, path)]
    .filter(([, at]) => at.length > 1)
    .map(([name, at]) => `${path}:${at.join(",")}: \`${name}\` is defined ${at.length} times`);
}

if (import.meta.main) {
  let files = process.argv.slice(2);
  if (files.length === 0) {
    const listed = spawnSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", "*.antt", "*.rt"], { encoding: "utf8", maxBuffer: 1 << 28 });
    if (listed.status !== 0) {
      console.error(listed.stderr);
      process.exit(2);
    }
    files = listed.stdout.split("\0").filter(f => f !== "" && existsSync(f));
  }
  const found = files.flatMap(f => problems(f, readFileSync(f, "utf8")));
  for (const p of found) console.error(p);
  if (found.length > 0) process.exit(1);
  console.log(`no name defined twice in ${files.length} files`);
}
