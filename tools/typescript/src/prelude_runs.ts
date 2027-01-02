#!/usr/bin/env bun
/**
 * Whether the prelude runs as a whole (#4424): Bazel builds the process that Verne starts from (`//crates/verne/stored:bytes`),
 * which is what the prelude leaves. A statement can go in by itself and still stop the whole.
 *
 *     bun tools/typescript/src/prelude_runs.ts
 *
 * It writes no file. `generated.ts` lists it as a keyed generator, so the prelude's text that ran last has its row in
 * `tools/generated_keys.tsv`: `renew.ts` asks again until a changed prelude has run, and `--check` fails until then, both
 * without a build where the row is current. The row speaks of the prelude's text only: a change to the crates that stops the
 * same text fails in Bazel's own build.
 */
import { spawnSync } from "node:child_process";
import { cratePath } from "../lib/crate_dirs.ts";
import { ROOT } from "../lib/toolkit.ts";

/** Why the build of `target` failed, from what Bazel said: the printer's own line, if there is one. */
export const reason = (stderr: string, target: string) => /^prelude_print: .*$/m.exec(stderr)?.[0] ?? `bazel build ${target} fails`;

if (import.meta.main) {
  const target = `//${cratePath("stored")}:bytes`;
  const r = spawnSync("bazel", ["build", "--norun_validations", target], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.status !== 0) {
    console.error(`the prelude doesn't run: ${reason(r.stderr ?? "", target)}`);
    process.exit(1);
  }
  console.log("the prelude runs as a whole, and Verne starts from it");
}
