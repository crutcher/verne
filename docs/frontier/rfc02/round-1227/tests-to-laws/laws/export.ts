// A new image is necessary for the three-argument methods. Select one
// small throwing seed per operation without looking at the proof costs.
import { strict as assert } from "node:assert";
import { appendFileSync, copyFileSync, readFileSync, writeFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { resolve } from "node:path";
import { absorbers, type Law, type Row } from "./infer";
import { verify } from "./check";

function witnesses(rows: Row[], laws: Law[]) {
  const calls: string[] = [];
  for (const {op, fixed} of absorbers(laws)) {
    const seed = rows.find(r => r.width === 64 && r.op === op && r.out === "OverflowError"
      && r.args.some(a => a === 0n || a === 1n));
    assert(seed);
    const [a,b] = seed.args;
    calls.push(op+"("+fixed+", "+a+", "+b+")", op+"("+a+", "+b+", "+fixed+")");
  }
  return calls;
}

function exportCalls(work: string, calls: string[]) {
  const exporter = resolve(import.meta.dir,"../../../definition/tools/export.jl");
  const dir = mkdtempSync(resolve(work, "batch-"));
  mkdirSync(dir+"/src");
  const jl = calls.map((s,i) => "t00"+(i+1)+"() = "+s).join("\n")+"\n";
  console.log(dir+"\n"+jl);
  writeFileSync(dir+"/flat.jl", jl);
  const julia = process.env.JULIA || process.env.HOME+"/.local/opt/julia-1.14.0-rc1/bin/julia";
  const env = {...process.env, OPENBLAS_NUM_THREADS:"1", TMPDIR:dir};
  const p = Bun.spawnSync(["timeout","-k","2","110",julia,"-O1","--startup-file=no","--threads=1",
    "-C","x86-64",exporter,"--batch","flat.jl","src"], {env, cwd:dir});
  const text = p.stdout.toString()+p.stderr.toString();
  writeFileSync(dir+"/export.log",text);
  if (!p.success || !text.includes("2 calls, 2 throws, 0 programs left out"))
    throw Error("Incomplete export\n"+text.slice(-1200));
  return dir;
}

function statements(image: string, calls: string[]) {
  // Assert behavior on a direct call to the public method in this image.
  // Neither the batch wrappers nor the exporter's expected values appear
  // in the proof. A timeout or a mismatch is inconclusive.
  let proof = `from std.List use [], ◌∷◌
from std.Option use Option, none, some
from std.Path use refl, ◌≡◌
from julia.Known use OverflowError
from julia.State use Ending, Ty, returned, uncaught
from julia.Types use typeof
from unknown.Common use i, moved, start_in
from unknown.FlatImage use image

abbrev pub error_type : Option Ending → Option Ty
error_type e = elim e [ some (uncaught v) ↦ some (typeof v) | _ ↦ none ]

`;
  for (let j = 0; j < calls.length; j++) {
    const call = calls[j];
    const op = call.split("(")[0];
    const id = image.match(new RegExp("^typeof⟨"+op+"⟩ = named (\\d+) empty$", "m"))?.[1];
    assert(id);
    const args = call.slice(op.length+1, -1).split(", ").map(x => BigInt.asUintN(64,BigInt(x)));
    const front = j % 2 === 0;
    const name = op+(front ? "_front" : "_end");
    const state = "(moved 1400 (start_in image "+id+" [ i "+args.join(", i ")+" ])).over";
    const goal = front ? "error_type "+state+" ≡ some OverflowError" : state+" ≡ some (returned (i "+args[2]+"))";
    proof += "-- "+call+"\npub "+name+" : "+goal+"\n"+name+" = refl\n\n";
  }
  return proof.trimEnd()+"\n";
}

export function contrast(work: string, cwd: string, rows: Row[], laws: Law[], cold: boolean) {
  const calls = witnesses(rows, laws);
  const dir = exportCalls(work,calls);
  const image = dir+"/src/FlatImage.antt";
  copyFileSync(image, cwd+"/src/FlatImage.antt");
  appendFileSync(cwd+"/src/Lib.antt", "pub mod FlatImage\n");
  verify(cwd, "Contrast", statements(readFileSync(image,"utf8"), calls), cold);
}
