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
  const { crate } = row;
  const dir = "generated/" + crate;
  const put = (path: string, data: string) => {
    const file = here + "/" + dir + "/" + path;
    mkdirSync(dirname(file), {recursive: true});
    write(file, data);
  };
  packageRow(put, row, f.moves + 2, row.name, false, false, true);
  return { name, crate, project: p, path: root + "/second-method/" + dir, work: p.dir };
}

export function packageRow(put: (path: string, text: string) => void,
  row: { crate: string; name: string; files: Record<string, string> }, end: number,
  word: string, unary: boolean, loop: boolean, benchmark = false) {
  const { crate, files } = row;
  for (const [path, data] of Object.entries(files)) put(path, data);
  const hit = loop ? `    for _i in 0usize..END {
        let n = jump::jump_with(&Installed, &mut s, END);
        if n > 0 { return n > 1; }
        if !matches!(stackless::run(&mut s, &[], 1), (1, Reason::Budget)) { return false; }
    }
    false` : `    if !matches!(stackless::run(&mut s, &[], 1), (1, Reason::Budget)) { return false; }
    if jump::jump_with(&Installed, &mut s, END - 2) != 0 { return false; }
    jump::jump_with(&Installed, &mut s, END - 1) == END - 1 && s.over.is_some()`;
  put("src/main.rt", read("main.rt.in").replaceAll("@tag@", word)
    .replace("@end@", String(end)).replace("@count@", String(edges.length)).replace("@edges@", edges.join(", "))
    .replaceAll("@entry@", unary ? "first" : "pair").replace("@mode@", unary ? "First" : "Pair")
    .replace("@second@", unary ? "" : ", Word::Int(y)").replace("@pattern@", unary ? "" : ", Word::Int(b)")
    .replace("@check@", unary ? "" : " && *b == y").replaceAll("@ys@", unary ? "[0u64]" : "EDGES")
    .replace("@hit@", hit).replace(/@timer@([\s\S]*?)@endtimer@/g, benchmark ? "$1" : ""));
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
${loop ? `        "//${root}/transcribe",\n` : ""}        "@rattle//library/std",
    ],
)
`);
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
