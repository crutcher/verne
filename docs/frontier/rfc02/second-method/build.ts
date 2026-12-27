// Package the frozen writer's output as separate binaries to measure each
// verdict. Every run supplies all files from the current discovery.
import { dirname } from "node:path";
import { mkdirSync, readFileSync } from "node:fs";
import { here, read, write } from "./stage";
import { trial } from "./trial";

const root = "docs/frontier/rfc02";
export const edges = [0n, 1n, 2n, 3n, 2n**32n, 2n**63n-1n, 2n**63n, 2n**63n+1n, 2n**64n-2n, 2n**64n-1n];
export function pack(name: string, target: string) {
  const { p, row, f } = trial(name, "ii", target);
  if (!row || row.name !== target) throw Error("wrong row");
  const { crate, files } = row;
  const dir = "generated/" + crate;
  const put = (path: string, data: string) => {
    const file = here + "/" + dir + "/" + path;
    mkdirSync(dirname(file), {recursive: true});
    write(file, data);
  };
  for (const [path, data] of Object.entries(files)) put(path, data);
  put("src/main.rt", read("main.rt.in").replaceAll("@tag@", row.name)
    .replace("@end@", String(f.moves + 2)).replace("@count@", String(edges.length)).replace("@edges@", edges.join(", ")));
  put("specs/Lib.antt", `pub mod ${row.name}
pub from Rattle.emit.specs.Table use Pick
`);
  put("proofs/Lib.antt", `from RattleGenerated.Prelude use ThisTarget
mod proofs ⦃this_target : ThisTarget⦄ where

pub mod ${row.name}
pub from Rattle.core.specs.Lemmas.Auto use auto as default_tactic
`);
  put("BUILD.bazel", `load("@rattle//bazel:rules.bzl", "rattle_binary")

rattle_binary(
    name = "${crate}",
    logic = "//${root}/emit:logic",
    o3 = True,
    deps = [
        "//crates/rattle/show",
        "//crates/rattle/testkit",
        "//${root}/emit",
        "//${root}/jump",
        "//${root}/stackless",
        "//${root}/stackless/checkpoint",
        "@rattle//library/std",
    ],
)
`);
  return { name, crate, project: p, path: root + "/second-method/" + dir, work: p.dir };
}

export function build(job: ReturnType<typeof pack>) {
  const start = performance.now();
  const result = Bun.spawnSync(["bazel", "build", "--jobs=2", "--profile=" + job.work + "/build.gz",
    "//" + job.path + ":" + job.crate], {cwd: here, stdout: "inherit", stderr: "inherit"});
  if (!result.success) throw Error("build failed for " + job.name);
  console.log(job.name, "Bazel wall seconds", ((performance.now()-start)/1000).toFixed(3));
  // Action durations include scheduling. A cache hit may leave no action.
  const data = Bun.gunzipSync(readFileSync(job.work + "/build.gz"));
  const profile = JSON.parse(new TextDecoder().decode(data));
  for (const a of profile.traceEvents) {
    if (a.cat === "action processing" && a.name.endsWith(":" + job.crate) && a.args?.mnemonic?.startsWith("Rattle"))
      console.log(job.name, a.args.mnemonic, (a.dur / 1e6).toFixed(3), "s");
  }
}

if (import.meta.main) for (const [name, target] of [[">","Greater"],["*","Times"]] as const) build(pack(name,target));
