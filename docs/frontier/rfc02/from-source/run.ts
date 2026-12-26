// VERNE=/path/to/verne JULIA=/path/to/julia-1.14.0-rc1/bin/julia bun run.ts
// Every file gets two fresh processes. The table supplies the explanations,
// never the yes or no. A changed result makes this command fail.
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const here = import.meta.dir;
const verne = process.env.VERNE ?? "verne";
const julia = process.env.JULIA ?? "julia";
const flags = ["-O1", "--startup-file=no", "--threads=1", "-C", "x86-64"];

function run(args: string[]) {
  const p = spawnSync("nice", ["-n", "19", "timeout", "60", ...args], {
    env: { ...process.env, OPENBLAS_NUM_THREADS: "1" },
  });
  if (p.error || p.signal || p.status === null || p.status > 1) {
    throw Error(`${args.at(-1)} could not run (${p.error || p.signal || p.status}) ${p.stderr}`);
  }
  return { ok: p.status === 0, bytes: p.stdout, err: p.stderr.toString() };
}

// Keep the foreign symbol or refusal number, if supplied. The line is useful
// when the diagnostic is the same for several language features.
export function inspect(file: string) {
  const v = run([verne, file]);
  if (v.ok) return { ...v, diagnosis: "-", line: "-" };
  const reason = /not supported by verne yet(.*)/.exec(v.err);
  const line = /in expression starting at .*\.jl:(\d+)/.exec(v.err)?.[1];
  if (!reason || !line) throw Error(file + "\n" + v.err);
  return { ...v, diagnosis: reason[1].trim() || "unnumbered", line };
}

export function reference(file: string) {
  const j = run([julia, ...flags, file]);
  if (!j.ok) throw Error(file + "\n" + j.err);
  return j.bytes;
}

function inventory(folder: string, listed: string[]) {
  const actual = readdirSync(join(here, folder)).filter(f => f.endsWith(".jl")).sort();
  if (actual.join("\n") !== listed.sort().join("\n")) {
    throw Error(folder + " does not match table.tsv");
  }
}

function main() {
  const version = run([julia, ...flags, "-e", "print(VERSION)"]).bytes.toString();
  if (version !== "1.14.0-rc1") throw Error("Unexpected Julia version " + version);
  const controls = join(here, "controls.jl");
  const control = inspect(controls);
  if (!control.ok || !control.bytes.equals(reference(controls))) {
    throw Error("The related cases in controls.jl did not match");
  }
  const rows = readFileSync(join(here, "table.tsv"), "utf8").trimEnd().split("\n").slice(1)
    .map(line => line.split("\t"));
  inventory("programs", rows.map(r => r[6]));
  const reductions = new Map<string, string>();
  const failures = new Map<string, string[]>();
  const matches: string[] = [];
  const changes: string[] = [];
  let calls = 0;
  let unnumbered = 0;
  let withoutHelpers = 0;
  for (const [name, , expected, helpers, feature, , program, small, diagnosis, line, count] of rows) {
    const file = join(here, "programs", program);
    const body = readFileSync(file, "utf8").split("\n# Calls\n")[1];
    const n = body?.match(/^println\(/gm)?.length ?? 0;
    if (n < 5 || n > 10 || n !== Number(count)) throw Error(program + " has " + n + " calls");
    const v = inspect(file);
    if (v.diagnosis === "unnumbered") unnumbered++;
    const j = reference(file);
    if (j.filter(b => b === 10).length < Number(count)) throw Error(program + " printed too little");
    calls += n;
    const same = v.ok && v.bytes.equals(j);
    if (same) {
      matches.push(name);
      if (helpers === "-") withoutHelpers++;
    } else {
      const label = v.ok ? "Output differs" : diagnosis === v.diagnosis && line === v.line
        ? feature : "Changed stop";
      if (!failures.has(label)) failures.set(label, []);
      failures.get(label)!.push(name);
    }
    if ((same ? "yes" : "no") !== expected || v.diagnosis !== diagnosis || v.line !== line) {
      changes.push(`${name} now ${same ? "matches" : v.ok ? "differs" : v.diagnosis + " at line " + v.line}`);
    }
    if ((expected === "yes") !== (small === "-")) throw Error(name + " has inconsistent reduction");
    if (small !== "-") {
      if (!reductions.has(small)) {
        const path = join(here, "stops", small);
        reference(path);
        reductions.set(small, inspect(path).diagnosis);
      }
      if (reductions.get(small) !== v.diagnosis) changes.push(name + " no longer agrees with " + small);
    }
  }
  inventory("stops", [...reductions.keys()]);
  console.log(`${rows.length} names, ${calls} calls, ${matches.length} matches, ${rows.length - matches.length} stops, ${reductions.size} reductions`);
  console.log(`${withoutHelpers} matches need no copied helpers`);
  console.log(`${unnumbered} stops have no diagnostic number or foreign symbol`);
  console.log("Matches\t" + matches.join(" "));
  for (const [feature, names] of [...failures].sort(([a,x],[b,y]) =>
    y.length - x.length || (a < b ? -1 : 1))) {
    console.log([names.length, feature, names.join(" ")].join("\t"));
  }
  if (changes.length) throw Error(changes.join("\n"));
}

if (import.meta.main) main();
