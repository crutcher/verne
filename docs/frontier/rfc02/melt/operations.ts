// Compare the replacement arithmetic and reference encoding with the
// quoted definitions. These terms take natural numbers, even at zero
// divisors. Julia's exceptional cases live in the enclosing program.
import { strict as assert } from "node:assert";
import { type V, code, Op, pair, num, zero, one, loadCode, equal } from "./values";
import { run, stats } from "./counter";
import { specialise, parameter, start, execute } from "./specialise";
import { written } from "./reference";

const closed = (name: string) => code(Op.Closed,0,loadCode(import.meta.dir + "/forms/" + name).root);
const reference = code(Op.Applied,0,closed("reference"),code(Op.Id));
let refs = 0;
for (const first of [0n,1n,999n]) {
  let r = pair(zero,num(first));
  for (let i=0; i<12; i++) {
    assert(equal(run(reference,r)!,written(r)));
    r = pair(one,pair(r,num(i*13+7)));
    refs++;
  }
}
let divisions = 0;
for (const kind of ["quotient","remainder"]) {
  const call = code(Op.Applied,0,closed(kind),code(Op.Left));
  const root = code(Op.Applied,0,code(Op.Applied,0,call,code(Op.Seq,0,code(Op.Right),code(Op.Left))),
    code(Op.Seq,0,code(Op.Right),code(Op.Right)));
  // Keep the state shape a pair. The second component passes through
  // for the next move, so both arguments stay unknown on each call.
  const step = code(Op.Fork,0,root,code(Op.Seq,0,code(Op.Right),code(Op.Right)));
  const shape = pair(parameter(true),parameter(true));
  for (const w of [1,8,16,32,64,128]) {
    const width = num(w), half = 1n << BigInt(w-1);
    const graph = specialise(step,width,shape,{repair:true});
    assert(!graph.reasons.length && graph.blocks === 1);
    const xs = [0n,1n,half-1n,half,half+1n,2n*half-1n,2n*half];
    for (const a of xs) for (const b of xs) {
      const x = pair(num(a),num(b));
      const expected = run(step,pair(width,x))!;
      const got = execute(start(graph,x),stats());
      assert(got && equal(got,expected),[kind,w,a,b].join(" "));
      divisions++;
    }
  }
}
console.log(refs,"reference encodings and",divisions,"signed operations matched Core");
