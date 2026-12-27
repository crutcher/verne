// Full reproduction. Only accept the specific known boundaries as stops.
// Other tool errors (including a failed proof) fail the run.
import { build, pack } from "./build";
import { lower } from "./lower";
import { measure } from "./measure";
import { split } from "./split";
import { here } from "./stage";
import { trial } from "./trial";

function attempt(run: () => unknown, refusal: string) {
  const start = performance.now();
  try { run(); }
  catch (e) {
    if (!(e instanceof Error) || !e.message.includes(refusal)) throw e;
    console.log("Stopped after", ((performance.now()-start)/1000).toFixed(3), "s.", e.message.split("\n")[0]);
  }
}

const calls = [pack(">", "Greater"), pack("*", "Times")];
for (const job of calls) {
  const begin = performance.now();
  job.project.antt("check", "--no-cache", "src");
  console.log(job.name, "no-cache AnTT seconds", ((performance.now()-begin)/1000).toFixed(3));
  build(job);
  measure(job);
}

// Same six call signatures, including a signed shift count.
trial("-", "ii");
trial("&", "ii");
attempt(() => trial("<<", "ii"), "unknown.Scan.blocked");
trial("==", "ii");
attempt(() => trial("ifelse", "bii"), "stopped at the step limit");
attempt(() => trial("~", "i"), "no function singleton");
attempt(() => trial("<<", "ii", undefined, here + "/more.jl"), "trial.Observe.limit");
trial("~", "i", undefined, here + "/more.jl");
if (split("ifelse", 3) !== split("ifelse", 3)) throw Error("non-repeatable case split");

// Try the actual table adapter, even for the independently exported image.
const fresh = trial("f", "i", undefined, here + "/fresh.jl");
attempt(() => lower(fresh.f, fresh.p.from), "table fixes basis.ProgramsImage");

// Confirm the existing generated files are byte-identical and build their proofs.
const old = Bun.spawnSync(["bun", "emit.ts", "--check"], {
  cwd: here + "/../emit", stdout: "inherit", stderr: "inherit",
});
if (!old.success) throw Error("existing emitter check failed");
