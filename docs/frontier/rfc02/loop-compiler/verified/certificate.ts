// Make a proof crate for the actual .contracts files. Bazel can read a
// second package root in scratch. Keep the large image out of the checkout.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { verifiedCases as cases } from "../emit";
import { loadModules } from "./load";
import { link } from "./link";

const directory = "docs/frontier/rfc02/loop-compiler/verified";
export const certificate = directory + "/certificate";

export function bundle(project: string) {
  const root = resolve(project, "packages");
  const home = resolve(root, certificate);
  const input = (name: string) => readFileSync(resolve(project, "src", name + ".antt"), "utf8");
  const write = (file: string, data: string) => writeFileSync(resolve(home, file), data);
  for (const d of ["src", "proofs"]) mkdirSync(resolve(home, d), { recursive: true });
  const deps = [
    "crates/rattle/facts", "crates/util/normalize", "crates/util/unicode",
    ..."ast base dispatch eval ir lexer lower platform syntax types xir".split(" ").map(c => "crates/verne/" + c),
    directory, ...["entry", "history", "jump", "plan", "playback", "resume", "invoke"].map(lib => directory + "/" + lib),
  ];
  write("BUILD.bazel", `load("@rattle//bazel:rules.bzl", "rattle_library")

rattle_library(
    name = "certificate",
    large = True,
    deps = [
${deps.map(d => `        "//${d}",`).join("\n")}
        "@rattle//library/std",
    ],
)
`);
  write("src/lib.rt", `#![targets("x86_64-linux")]
#![total]
#![never_panics]

//! The theorems in proofs/ consume the jump contracts directly.
`);
  const modules = [
    "Reduce", "Call", ...loadModules, "Guard", "Rule", "Frame", "Driver", "Replay", "Engine",
    "Primitive", "Compiler", "Dispatch", "Words", "Bridge", "Restore", "Start",
    ...cases.flatMap(id => ["Loop" + id + "Program", "Loop" + id + "Source", "Loop" + id, "Check" + id]),
  ];
  for (const mod of modules) {
    const body = mod.startsWith("Check") ? link(mod.slice(5), true) : input(mod);
    // Program modules contain the original bytes. A Julia comment
    // might itself mention a name such as Rattle.Rule.
    const nested = mod.endsWith("Program") ? body : body.replace(/Rattle\.([A-Z]\w*)/g, (_, m) => {
      if (!modules.includes(m)) throw Error("Missing module " + m);
      return "Rattle.certificate.crate.proofs." + m;
    });
    write("proofs/" + mod + ".antt", nested);
  }
  // Compile the exact public statements that a reader sees in the checkout.
  modules.push("Theorems");
  write("proofs/Theorems.antt", readFileSync(resolve(import.meta.dir, "Theorems.antt"), "utf8"));
  write("proofs/Lib.antt", `from RattleGenerated.Prelude use ThisTarget
mod proofs ⦃this_target : ThisTarget⦄ where
` + modules.map(m => "pub mod " + m + "\n").join(""));
  return root;
}
if (import.meta.main) console.log(bundle(Bun.argv[2]!));
