// Replay a generated proof with a different question and an arbitrary caller.
// Everything generated here stays in scratch space.
import { appendFileSync, cpSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const home = import.meta.dir, root = resolve(home, "../../../");
const input = root + "/unknown-inputs";
const { EVAL_WORK, HOME, ANTT, RATTLE } = process.env;
if (!EVAL_WORK) throw Error("Set EVAL_WORK to a scratch directory");
const dir = mkdtempSync(resolve(EVAL_WORK, "domain-")), cwd = dir + "/proof", src = cwd + "/src/";
const env = { ...process.env, RATTLE: RATTLE || HOME + "/src/crutcher/rattle" };
const antt = ANTT || HOME + "/.local/share/rattle-toolchains/3237c149/antt";
console.log(cwd);
cpSync(input + "/src", src, { recursive: true });
cpSync(input + "/antt.sh", cwd + "/antt.sh");
symlinkSync(root + "/definition", dir + "/definition");
const setup = Bun.spawnSync(["bash", "antt.sh", "--version"], { cwd, env });
if (!setup.success) throw Error(setup.stderr.toString());

// The loop and its machine states come from the original module.
// An exhausted branch cannot be a successful leaf. Live.done needs no
// top-level return path. The original tracks and computed prove the returns.
const old = readFileSync(src + "BaseInner.antt", "utf8");
const header = old.indexOf("use unknown.Return as R");
const begin = old.indexOf("mod _ (ain0 bin0 : ℕ) where");
if (header < 0 || begin < header || !old.includes("pub tracks :")) throw Error("No loop proof");
const replay = old.slice(0, header)
  + "from unknown.BaseInner use from15, plain, at15\n"
  + "from unknown.BaseCalls use Site, launch\nuse unknown.Live as R\n\n"
  + old.slice(begin)
      .replace("(ain0 bin0 : ℕ) where", "(ain0 bin0 : ℕ) (site : Site) where")
      .replace("launched = start_in image 117", "launched = launch site 117")
      .replace(/(R\.done .*? k) \d+ refl/g, "$1");
writeFileSync(src + "LiveInner.antt", replay);
cpSync(root + "/base-compiled/specs/Run.antt", src + "RunExact.antt");
for (const f of ["RunExact", "Live", "LiveInner", "Domain"]) {
  if (f === "Live" || f === "Domain") cpSync(home + "/" + f + ".antt", src + f + ".antt");
  appendFileSync(src + "Lib.antt", "pub mod " + f + "\n");
}

const p = Bun.spawnSync(["timeout", "-k", "2", "110", antt, "check", "-j", "1",
  "--process-memory", "4GiB", "src/Domain.antt"], { cwd, env });
const log = p.stdout.toString() + "\n" + p.stderr.toString();
writeFileSync(cwd + "/check.log", log);
if (!p.success) {
  console.error(log.slice(0, 1500));
  process.exit(1);
}
console.log(log.split("\n").find(l => l.includes("declaration(s) admitted"))?.split(";")[0]);

// Inspect Julia's optimizer and run bounded source tests one version at a time.
for (const version of ["rc1", "rc2"]) {
  const julia = HOME + "/.local/opt/julia-1.14.0-" + version + "/bin/julia";
  const q = Bun.spawnSync(["timeout", "30", julia, "-O1", "--startup-file=no", "--threads=1", home + "/probe.jl"],
    { env: { ...env, OPENBLAS_NUM_THREADS: "1" }, stdout: "inherit", stderr: "inherit" });
  if (!q.success) process.exit(1);
}
