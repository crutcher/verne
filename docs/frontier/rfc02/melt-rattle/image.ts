// Instantiate the checked equality with the exported image and its real
// dispatch. Use the exact specification text that goes into Rattle. Only
// module paths change when it is checked outside a Rattle crate.
import { strict as check } from "node:assert";
import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { type V, Kind } from "../melt/values";
import { entries } from "../melt/check";
import { markers } from "../melt/prepare";
import { list, literals, names } from "./graph";
import { read } from "./wire";
import { methods } from "./examples";

// Validate the correspondence between the wire's entry and the shared
// encoding printed by AnTT. Registers are numbered in tree traversal order.
function entry(path: string, root: V, first: number) {
  const lines = readFileSync(path, "utf8").split("\n");
  let at = Number(lines[0])+1;
  const row = () => lines[at++];
  const vs = Array.from({length: Number(row())}, row);
  at+=2;
  const ts = Array.from({length: Number(row())}, () => row().split(" ").map(Number));
  const refs = new Map<V, Set<number>>();
  function closed(i: number, v: V) {
    if (refs.get(v)?.has(i)) return;
    const [k,a,b] = vs[i].split(" ");
    if (k === "0") {
      check(v.k === Kind.Num && v.n === BigInt(a));
    } else {
      check(k === "1" && v.k === Kind.Pair);
      closed(Number(a),v.a);
      closed(Number(b),v.b);
    }
    if (!refs.has(v)) refs.set(v,new Set());
    refs.get(v)!.add(i);
  }
  let count: bigint | undefined;
  function pattern(i: number, v: V): string {
    const [k,a,b] = ts[i];
    switch(k) {
      case 0: closed(a,v); return "(known (num 0))";
      case 1:
        check(v.k === Kind.Num);
        if (a === 0) count=v.n;
        else check.equal(v.n,markers[a-1]);
        return "(nat "+a+")";
      case 2: check(a===0 && v===root.a); return "(any 0)";
      case 3:
        check(v.k===Kind.Pair);
        return "(pair "+pattern(a,v.a)+" "+pattern(b,v.b)+")";
      default: throw Error("expected a first-order state");
    }
  }
  const shape=pattern(first,root);
  check(count!==undefined);
  return {count,shape};
}

export function anchor(dir: string, starts: string, input: string, method: string, key: string, generated: string) {
  const b=read(input)[0], xs=names(b), args=xs.join(" ");
  const methodInfo=entries(starts).find(m=>m.name===method)!;
  const {count,shape}=entry(input,methodInfo.state,b.state);
  const stem="From"+key.replaceAll("_",""), graph=stem+"Graph", path=dir+"/src/";
  const specs=generated+"/"+key+"/specs/";
  const add=(name:string, text:string) => {
    writeFileSync(path+name+".antt",text);
    appendFileSync(path+"Lib.antt","pub mod "+name+"\n");
  };
  add(graph,readFileSync(specs+"Graph.antt","utf8"));
  let text=readFileSync(specs+"Lib.antt","utf8");
  if(text.includes("pub mod Compare")) {
    add(stem+"Compare",readFileSync(specs+"Compare.antt","utf8"));
    text=text.replace("pub mod Compare\n","");
  }
  add(stem+"Spec",text.replace("pub mod Graph\n","").replaceAll("Rattle."+key+".specs.","last."+stem));
  const base=markers.slice(0,b.width).join(" ");
  add(stem,`-- Image method ${method}. Dispatch costs one move before the budget starts.
from Prim.Native.Nat use ℕ, ◌≤◌
from std.List use [], ◌∷◌
from std.Path use ◌≡◌, refl
from julia.State use State, struct, named, bits, empty
from julia.Run use booted
use julia.Known as K
from own.${methodInfo.suite}Image use image
from own.Encode use encodeState
from own.Finish use step, see, S
from machine.Core use num, V
use machine.Core as C
from melted.Tree use build, Tree, known, any, nat, pair, lit, put
from melted.Check use Checked
from melted.Watch use watch
from melted.Meaning use times
from compiler.Words use Context, load
from last.Julia use quiet, calm
from last.Image use plug, next, replay
from last.${graph} use graph, block0
from last.${stem}Spec use Output, rebuild, Agrees, exact

abbrev pub initial : ${"ℕ → ".repeat(b.width)}State
initial ${args} = next (booted image (struct (named ${methodInfo.id} empty) empty) ${list(xs.map(x=>"bits K.Int64 "+x))})

abbrev heap : V → V
heap (C.pair h t) = h
heap _ = num 0

abbrev pub context : (ℕ → Tree) → Context
context rows =
  let seed = encodeState (initial ${base}) in
  record { count = ${count}; heap = heap seed;
    state = put rows ${b.state} (plug ${shape} seed) }

pub dispatched : (rows : ℕ → Tree) (${args} : ℕ) →
    let c = context rows in
    encodeState (initial ${args}) ≡ build (load c ${literals(xs)}) (block0 c).state
dispatched rows ${args} = refl

pub from-image : (rows : ℕ → Tree) →
    Checked (watch step see calm) quiet (graph (context rows)) →
    (n ${args} : ℕ) (r : Output) → Agrees n ${args} r →
    let out = rebuild r (context rows) in
    (out.moves ≤ n) × S (times next out.moves (initial ${args})) out.state
from-image rows ok n ${args} r h =
  let c = context rows in
  replay (graph c) (block0 c) refl ok (load c ${literals(xs)}) tt
    (initial ${args}) (dispatched rows ${args}) n (rebuild r c) (exact n ${args} r h c)
`);
  return stem;
}

if (import.meta.main) {
  const w = process.env.EVAL_WORK!, dir=w+"/melt-proof-julia/last";
  const [m,k]=methods.find(([,k])=>k===process.argv[2])!;
  anchor(dir,process.env.STARTS!,w+"/"+k+".wire",m,k,import.meta.dir);
}
