// Regenerate what is checked in, prove it and run the linked binary.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { verifiedCases as cases } from "../emit";
import { generate } from "./compile";
import { pins } from "./pins";
import { bundle, certificate } from "./certificate";
import { build, checked, env, folder, root, run, workspace } from "./workspace";

const here = import.meta.dir;
const pkg = folder + "/verified";
const args = Bun.argv.slice(2);
if (args.some(a => a !== "--cold" && a !== "--pauses")) {
  throw Error("Usage: bun verified/check.ts [--cold] [--pauses]");
}

if (!cases.length || new Set(cases).size !== cases.length) throw Error("Check cases.tsv");
const files = generate();
for (const [file, expected] of [...Object.entries(files), ...Object.entries(pins(cases))]) {
  if (readFileSync(resolve(here, file), "utf8") !== expected) throw Error("Regenerate " + file);
}
for (const lib of ["", "plan", "jump", "entry"]) {
  if (!/^pub mod Pin$/m.test(readFileSync(resolve(here, lib, "proofs/Lib.antt"), "utf8")))
    throw Error("Missing contract check in " + lib);
}
console.log(cases.length, "loops,", Object.keys(files).length, "generated files match");
const repo = workspace();
const log = run(root, ["bun", resolve(here, "../run.ts"), "--verified",
  ...(args.includes("--cold") ? ["--cold"] : [])], true);
const project = /^Project and Rattle output in (.+)$/m.exec(log)?.[1];
if (!project) throw Error("Missing proof project");
if (existsSync(resolve(repo, certificate))) throw Error("Local package shadows generated certificate");
bundle(project);
build(repo, project, ["//" + certificate, "//" + pkg + "/demo"]);
checked(repo, pkg + "/demo", "demo");
if (args.includes("--pauses")) {
  Object.assign(env, { LOOP_PROJECT: project });
  const rows = run(root, ["bun", resolve(here, "../bench/run.ts"), "--verified", "--check"], true);
  if (rows !== readFileSync(resolve(here, "../bench/pauses.tsv"), "utf8"))
    throw Error("Changed pause counts");
}
