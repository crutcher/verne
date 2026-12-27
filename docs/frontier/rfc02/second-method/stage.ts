// Only the scratch project needs local mounts. Import the real scanner,
// image and jump contract, with the same sources in and out of Bazel.
import { mkdirSync, mkdtempSync, readFileSync, cpSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { exportBatch } from "../unknown-inputs/workflow";

export const here = import.meta.dir;
export const read = (path: string) => readFileSync(resolve(here, path), "utf8");
export const write = (path: string, data: string) => writeFileSync(path, data);
const { HOME, EVAL_WORK, RATTLE = HOME + "/src/crutcher/rattle",
  ANTT = HOME + "/.local/share/rattle-toolchains/3237c149/antt" } = process.env;

export function stage(source?: string) {
  if (!EVAL_WORK) throw Error("set EVAL_WORK to a scratch directory");
  const dir = mkdtempSync(resolve(EVAL_WORK, "trial-"));
  const lib = RATTLE + "/antt/lib", logic = RATTLE + "/rattle/logic";
  const mounts: Record<string, string> = {
    std: lib, native: lib + "/native", text: lib + "/native-text",
    RattleIeee: logic + "/semantics/ieee", RattleIntegers: logic + "/semantics/integers",
    RattleSep: logic + "/sep",
  };
  function project(name: string, path?: string) {
    const root = path ? dir + "/" + name : dir;
    mkdirSync(root, { recursive: true });
    write(root + "/antt-project.json", JSON.stringify({ name, mounts, "native-extensions": ["nat", "char", "string"] }));
    if (path) {
      cpSync(resolve(here, "../" + path + "/src"), root + "/src", { recursive: true });
      mounts[name] = root;
    }
  }
  project("julia", "definition");
  project("basis", "stackless/basis");
  project("unknown", "unknown-inputs");
  project("trial");
  const src = dir + "/src/";
  mkdirSync(src);
  const modules = new Set<string>();
  function put(name: string, body: string) {
    write(src + name + ".antt", body);
    modules.add(name);
    write(src + "Lib.antt", [...modules].map(s => "pub mod " + s + "\n").join(""));
  }
  put("Observe", read("Observe.antt"));
  put("Rule", read("../jump/specs/Rule.antt"));
  put("Table", read("../emit/specs/Table.antt").replace("Rattle.jump.specs.Rule", "trial.Rule"));
  const image = source ? exportBatch(dir, resolve(source)) : read("../stackless/basis/src/ProgramsImage.antt");
  if (source) put("Export", image);
  const from = source ? "trial.Export" : "basis.ProgramsImage";
  function antt(mode: "nf" | "check", ...args: string[]) {
    const p = Bun.spawnSync([ANTT, mode, "-j", "2", "--process-memory", "4GiB", ...args], { cwd: dir });
    if (!p.success) {
      const msg = p.stderr.toString() + p.stdout.toString();
      write(dir + "/error", msg);
      throw Error(mode + " in " + dir + " " + (msg.slice(0, 1200) || p.signalCode || p.exitCode));
    }
    return p.stdout.toString().trim();
  }
  return { dir, put, antt, image, from };
}
