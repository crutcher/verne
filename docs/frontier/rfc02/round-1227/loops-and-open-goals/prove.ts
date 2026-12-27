// Read one final test as a specification for a method in an exported image.
// No claim about lowering, the export, or Julia redefinitions of <=.
import { readFileSync } from "node:fs";
import { fromFile, inputs } from "./prepare";
import { partial, proveRank, verify } from "./verify";

function contract(source: string) {
  const line = source.trimEnd().split("\n").at(-1)!;
  const m = /^[a-z]\w*\(([a-z]\w*)::Int64\) = (0|[1-9]\d*) <= ([a-z]\w*)\(\1\) <= (0|[1-9]\d*)$/.exec(line);
  if (!m || BigInt(m[2]!) > BigInt(m[4]!) || BigInt(m[4]!) >= 2n ** 63n)
    throw Error("Expected a final test such as ok(n::Int64) = 0 <= f(n) <= 63");
  return { name: m[3]!, lo: m[2]!, hi: m[4]! };
}

function word(s: string) {
  const half = 2n ** 63n;
  if (s === "typemin(Int64)") return half;
  if (s === "typemax(Int64)") return half-1n;
  return BigInt.asUintN(64, BigInt(s));
}

// The exporter only proposes witnesses. Recheck each on the top-level entry.
// A rejected proposal is inconclusive. Budget exhaustion never refutes a law.
function examples(stage: string, spec: ReturnType<typeof contract>, module: string) {
  const image = readFileSync(stage+"/src/ProbeImage.antt","utf8");
  const candidate = readFileSync(stage+"/src/Candidate.antt","utf8");
  if (!candidate.includes("pub tracks :") || !candidate.includes("launched = start_in image")) return;
  let code = `from Prim.Native.Nat use ◌<◌, ◌^◌
from std.Bool use false, true, ◌&&◌
from std.Path use refl, ◌≡◌
from julia.State use returned
from unknown.Common use Ends, at_most, i
from unknown.Candidate use launched, tracks

`;
  let missed: string | undefined;
  let count = 0;
  for (const m of image.matchAll(/\(struct typeof⟨t00([1-6])⟩ empty, bits Int64 (\d+),/g)) {
    const j = Number(m[1])-1;
    const arg = word(inputs[j]!);
    const r = BigInt(m[2]!);
    if (r >= 2n ** 64n) continue;
    const value = BigInt.asIntN(64,r);
    const ok = BigInt(spec.lo) <= value && value <= BigInt(spec.hi);
    const name = "probe"+(j+1);
    code += `pub ${name} : (${arg} < 2 ^ 64) × (${r} < 2 ^ 64) ×
  Ends (launched ${arg}) (returned (i ${r})) ×
  ((at_most ${spec.lo} ${r} && at_most ${r} ${spec.hi}) ≡ ${ok})
${name} = (omega, omega, (tracks ${arg} 65).0 (i ${r}) refl, refl)

`;
    count++;
    if (!ok) missed ??= spec.name+"("+inputs[j]+") returned "+value+" ("+module+"."+name+")";
  }
  if (count === 0) return;
  verify(stage, module, code);
  console.log("Checked "+count+" concrete returns in "+module+".antt");
  return missed;
}

function prove() {
  const query = process.argv[2] === "--ask";
  if (process.argv.length !== (query ? 6 : 3)) throw Error("Use prove.ts FILE.jl or prove.ts --ask PROJECT LO HI");
  const source = readFileSync(query ? process.argv[3]+"/src/Candidate.antt" : process.argv[2]!, "utf8");
  const spec = query ? contract("ask(n::Int64) = "+process.argv[4]+" <= candidate(n) <= "+process.argv[5]) : contract(source);
  if (query) {
    const name = /^-- Written by flatten.ts from the lowered code of `([a-z]\w*)`/.exec(source)?.[1];
    if (!name || !/^pub selected : \(arg0 : ℕ\) →/m.test(source) || !/^plain f arg0 =/m.test(source))
      throw Error("Use the checked unary word image printed by the file command");
    spec.name = name;
  }
  console.log("Asking if every Int64 satisfies "+spec.lo+" <= "+spec.name+"(n) <= "+spec.hi);
  const stage = query ? process.argv[3]! : fromFile(source, spec.name);
  console.log("Using ProbeImage.antt at its final world with quiet execution. Lowering and export are trusted.");
  try {
    const miss = examples(stage, spec, query ? "QuerySamples" : "Samples");
    if (miss) {
      console.log("COUNTEREXAMPLE in this image. "+miss);
      process.exitCode = 1;
      return;
    }
  } catch (e) { console.log("Could not confirm the probes.", String(e)); }
  try {
    const r = proveRank(stage, "Candidate");
    if (r.top && r.claim === "whole")
      console.log(r.top+" checks a normal return for every Int64.");
    else if (r.claim === "when_small")
      console.log(r.theorem+" checks completion only when the vector length is below 2^63.");
    else
      console.log(r.theorem+" checks completion to a recorded outcome via "+r.kind+".");
  } catch (e) { console.log("Completion rule inconclusive.", String(e)); }
  try {
    const r = proveRank(stage, "Candidate", spec);
    console.log("PROVED in this image. "+r.theorem+" covers every Int64.");
  } catch (err) {
    try {
      const covered = partial(stage, "Candidate");
      console.log(covered.message);
      if (covered.nonpositiveZero && spec.lo === "0")
        console.log("It remains to show that positive inputs give a result in 0.."+spec.hi+".");
    }
    catch (e) { console.log("No immediate exit proof.", String(e)); }
    throw err;
  }
}

try { prove(); }
catch (e) {
  console.log("UNKNOWN. The interval is open.", e instanceof Error ? e.message : String(e));
  process.exitCode = 2;
}
