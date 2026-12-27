// Inventory the direct calls in these five saved images. Resolve their
// literal addresses and compare the heap bytes, ignoring printed comments.
// This recognizes the specific AnTT export format, not general Julia code.
import {readFileSync} from "node:fs";

const images = (process.env.IMAGES ?? "/opt/verne-yardstick/images") + "/all442/count/work/project/src";
const spec = readFileSync(process.env.EVAL_WORK + "/definition/src/Simd.antt", "utf8");
const bodies = new Map<string,string>();
for (const [,id,text] of spec.matchAll(/^(ir_\w+) = bytes (".*")$/gm)) bodies.set(JSON.parse(text!), id!);
if (bodies.size !== 4) throw Error("Check the set of literals");
for (const id of ["D0014","D0015","D0022","D0268","D0577"]) {
  const image = readFileSync(images+"/"+id+"Image.antt","utf8");
  const heap = new Map<string,string>();
  for (const [,addr,bytes] of image.matchAll(/^  \(start (\d+), record \{ type = String; .*?cells = \[ ([^\]]+)\]/gm)) {
    const cells = Array.from(bytes!.matchAll(/byte(\d+)/g), m => Number(m[1]));
    if (cells.pop() === 0) heap.set(addr!,Buffer.from(cells).toString("utf8"));
  }
  const names: string[] = [];
  for (const code of image.split("    code = [").slice(1)) {
    const lines = code.split("    ];")[0]!;
    const site = lines.match(/eval \(arg \(global \d+ 'llvmcall'\)\),  -- (\d+)/);
    if (!site) continue;
    const direct = lines.match(/eval \(call \[ ssa (\d+), lit \(ref String \(start (\d+)\)\)/);
    if (!direct || direct[1] !== site[1]) throw Error("Check call in "+id);
    const name = bodies.get(heap.get(direct[2]!) ?? "");
    if (!name) throw Error("Unknown code in "+id);
    names.push(name);
  }
  const references = image.match(/global \d+ 'llvmcall'/g) ?? [];
  const rotations = image.match(/entry Foreign\.llvm_fshl_v8i64/g) ?? [];
  if (names.length !== references.length || new Set(names).size !== 4) throw Error("Recheck "+id);
  console.log(id, names.sort().join(" "), rotations.length, "funnel shift sites");
}
