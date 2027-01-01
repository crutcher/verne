// The only input specific to a call is its signature and its exported image.
// Printed terms and probes suggest proofs. No parse is trusted by AnTT.
import { readFileSync, writeFileSync } from "node:fs";
const [draw, mode, ...ids] = process.argv.slice(2);
const signatures = new Map(readFileSync(draw,"utf8").split("\n")
  .filter(x => /^\d/.test(x)).map(s => {
    const [rank, , key] = s.split("\t");
    return [rank, key];
  }));
["V","V","V","VI","VII","VV","I","V"].forEach((key,i) => signatures.set(String(21+i),key));

const preamble = `from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from std.Option use Option
from julia.State use State, Ending
from julia.Lists use join
from openbase.Trace use Mark, trace
from openbase.Vector use Data, word, begin, pair
from openbase.Cuts use run, variables
use openbase.Batch1 as L
`;

function args(id:string) {
  const key = signatures.get(id)!;
  if (!["V","VV","VI","VII"].includes(key)) throw Error("unsupported signature");
  const extra = key==="VV" ? "m b" : ["[]","[ word x ]","[ word x, word y ]"][key.length-1];
  const inputs = key==="VV" ? "m b" : ["","x","x y"][key.length-1];
  const formals = key==="VV" ? " (m : ℕ) (b : Data)" : [""," (x : ℕ)"," (x y : ℕ)"][key.length-1];
  return {
    start: `${key==="VV" ? "pair" : "begin"} L.image L.call${id} n a ${extra}`,
    inputs, formals,
    types: "ℕ → Data → "+(key==="VV" ? "ℕ → Data → " : "ℕ → ".repeat(key.length-1)),
    probe: key==="VV" ? "2 (λ _. 13)" : ["","2","2 3"][key.length-1]
  };
}

function probe(id:string) {
  const {start,inputs,types,probe} = args(id);
  const run = (n:number) => `trace 600 0 (start${id} ${n} (λ _. 7) ${probe})`;
  return `
abbrev pub start${id} : ${types}State
start${id} n a ${inputs} = ${start}

abbrev pub profile${id} : List (ℕ × Mark)
profile${id} = join (${run(0)}) (join (${run(4)}) (${run(1)}))

abbrev pub opened${id} : List ℕ
opened${id} = [ ${[0,4,1].map(n => `variables (run 600 (start${id} ${n} (λ _. 7) ${probe})).heap`).join(", ")} ]

abbrev pub straight${id} : ${types}Option Ending
straight${id} n a ${inputs} = (run L.fuel${id} (start${id} n a ${inputs})).over
`;
}

if (mode==="probe") {
  writeFileSync("src/Probes.antt",preamble+ids.map(probe).join(""));
  process.exit(0);
}

// How many type variables the call leaves, one for each method with a `where` that it calls: for 0, 4 and 1 elements
function opens(id:string) {
  const counts = [...readFileSync("op"+id,"utf8").matchAll(/\d+/g)].map(m => +m[0]);
  if (counts.length!==3) throw Error("type variables "+counts);
  return counts;
}

type Mark = { time:number, tag:string, arg:number, value:number };
function paths(id:string) {
  const text = readFileSync("pr"+id,"utf8");
  const paths:Mark[][] = [[]];
  for (const [,time,tag,arg,value] of text.matchAll(/\((\d+), openbase.Trace\.(\w+)(?: (\d+))?(?: (\d+))?\)/g)) {
    paths.at(-1)!.push({time:+time,tag,arg:+arg,value:+value});
    if (tag==="ended") paths.push([]);
  }
  if (paths.length!==4 || paths.pop()!.length) throw Error("incomplete profile");
  return paths;
}

// Read a very small grammar of Nat expressions from nf. A new expression
// outside this grammar should cost a refusal, never a broader theorem.
function arithmetic(s:string) {
  const ts = s.replaceAll("Prim.Native.Nat.","").match(/[()]|[^() ]+/g)!;
  let p = 0;
  function expr():string {
    const next = ts[p++];
    if (/^(?:n|x|y|m|[0-9]+)$/.test(next)) return next;
    if (next!=="(") throw Error("unreadable "+next);
    const op = ts[p++].match(/^◌([+*%\-])◌$/);
    if (!op) throw Error("unhandled operation");
    const result = `(${expr()} ${op[1]} ${expr()})`;
    if (ts[p++]!==")") throw Error("bad expression");
    return result;
  }
  const term = expr();
  if (p!==ts.length) throw Error("remainder");
  return term;
}

function header(id:string) {
  const s = readFileSync("st"+id,"utf8").trim();
  const m = s.match(/\.returned \(julia.State.bits \(julia.State.named (\d+) julia.State.empty\) (.+)\)\)$/);
  if (!m) throw Error("no scalar");
  if (m[1]==="16") return `returns s (int ${arithmetic(m[2])})`;
  if (m[1]==="12") {
    const cmp = m[2].match(/compare n (0|m)\)/);
    if (cmp) return `returns s (bool (Local.equal n ${cmp[1]}))`;
  }
  throw Error("no rule");
}

function generate(id:string) {
  const {formals,start} = args(id);
  const ps = paths(id);
  const open = opens(id);
  // an answer `returns s ...`, from the state with those variables
  const ending = (i:number, x:string) => x.replace(/^(\w+(?:\.\w+)?) s\b/, (_,f) => f+" "+"(variable ".repeat(open[i])+"s"+")".repeat(open[i]));
  const path = ps.find(p => p.some(m => m.tag==="address"));
  const fuel = 30 + Math.max(...ps.map(p=>p.at(-1)!.time));
  let source = `mod _ (n : ℕ) (a : Data)${formals} where
  abbrev pub s : State
  s = ${start}
`;
  function def(name:string,type:string,expr:string) {
    source += `\n  abbrev pub ${name} : ${type}\n  ${name} = ${expr}\n`;
  }
  let proof = "refl";
  if (!path) {
    if (new Set(open).size!==1) throw Error("a type variable on some paths");
    def("answer","Answer",ending(0,header(id)));
  } else {
    const address = path.findIndex(m => m.tag==="address");
    const at = path[address], next = path[address+1];
    if (next.time!==at.time+1 || !["load","store"].includes(next.tag)) throw Error("separated access");
    const ix = ["","1","(raw x)","(raw y)","n"][at.arg];
    if (!ix) throw Error("unknown index");
    const inside = path[address-1];
    const first = path.find((m,i) => ps[0][i]?.value!==m.value && m.tag.endsWith("test"))!;
    if (!first || inside.tag!=="test") throw Error("no test");
    const local = first.tag==="local_test";
    const pre = first.value===0;
    const repeated = first.time!==inside.time && !pre;
    const result = path.at(-1)!, fail = ps[0].at(-1)!;
    const store = next.tag==="store";
    const x = next.arg===2 ? "x" : "y";
    def("index","ℕ",ix);
    def("fits","Bool","ltb (offset index) n");
    def("hit","Answer",ending(ps.indexOf(path),store ? `changed s (offset index) (word ${x})` :
        (result.arg===55 ? "wrong s" : "returns s")+" (word (a (offset index)))"));
    // With an early test the known input 0 ends there. A miss after it is taken to leave what a hit leaves; AnTT decides.
    def("miss","Answer",ending(pre ? ps.indexOf(path) : 0,local ? "no_index s" : fail.arg===16 ? "returns s (word y)" :
        fail.arg===12 ? "returns s (bool false)" : "outside s index"));
    if (pre) {
      def("early","Bool","ltb (lifted 64 n) (lifted 64 index)");
      def("later","Answer","cond fits hit miss");
      def("answer","Answer","cond early ("+ending(0,"returns s unit")+") later");
    } else def("answer","Answer","cond "+(local ? "(Local.equal n 1)" : "fits")+" hit miss");
    def("cut","State",`run ${first.time} s`);
    const atCut = local ? "Local.force" : "force";
    def("side","State",`${atCut} ${first.arg} cut ${pre ? "false" : "true"}`);
    if (first!==inside) {
      def("check","State",`run ${inside.time-first.time} side`);
      def("passed","State",`force ${inside.arg} check true`);
    }
    const from = first===inside ? "side" : "passed";
    def("site","State",`run ${at.time-inside.time} ${from}`);
    const h = local ? "(Local.singleton n h)" : "h";
    const lemma = store ? `replace site n a index ${h} refl refl refl ${x} refl` :
        `fetch site n a index ${h} refl refl refl refl`;
    const left = fuel - first.time, rem = fuel - inside.time;
    const pass = `skip ${from} ${fuel-at.time} ${at.time-inside.time} hit
            (ap (final ${fuel-at.time-2}) (${lemma}) ∙ refl)`;
    proof = `skip s ${left} ${first.time} answer\n      `;
    if (pre) {
      proof += `(split cut ${left} ${first.arg} early (${ending(0,"returns s unit")}) later refl (λ _. refl)
        (λ _. skip side ${rem} ${inside.time-first.time} later
          (split check ${rem} ${inside.arg} fits hit miss refl
            (λ h. ${pass}) (λ _. refl))))`;
    } else {
      const branch = local ? "Local.split" : "split";
      const q = local ? "(Local.equal n 1)" : "fits";
      const yes = repeated ? `skip side ${rem} ${inside.time-first.time} hit
          (again check ${rem} ${inside.arg} fits hit refl ${h} (${pass}))` : pass;
      proof += `(${branch} cut ${left} ${first.arg} ${q} hit miss refl
        (λ h. ${yes}) (λ _. refl))`;
    }
  }
  source += `\n  pub correct : final ${fuel} s ≡ answer\n  correct = ${proof}\n`;
  const uses = new Map([
    ["Prim.Native.Nat","ℕ ◌+◌ ◌*◌ ◌-◌ ◌%◌"], ["native.Bool","ltb"],
    ["std.Bool","Bool cond true false"], ["std.List","[] ◌∷◌"],
    ["std.Path","ap refl ◌≡◌ ◌∙◌"], ["julia.State","State"], ["julia.Rows","int bool unit"],
    ["julia.Bits","lifted"], ["openbase.Vector","Data word raw begin pair"],
    ["openbase.Access","offset"],
    ["openbase.Cuts","Answer final run returns variable changed outside wrong no_index force skip split again fetch replace"]
  ]);
  let imports = "";
  for (const [mod,list] of uses) {
    const ns = list.split(" ").filter(w => {
      if (w==="◌∷◌") return source.includes("[ word");
      if (w==="split") return source.includes("(split ");
      if (w==="[]" || w.includes("◌")) return source.includes(w==="[]" ? "[" : w[1]);
      return source.split(/[^\p{L}_]+/u).includes(w);
    });
    if (ns.length) imports += "from "+mod+" use "+ns.join(", ")+"\n";
  }
  if (source.includes("Local.")) imports += "use openbase.Local as Local\n";
  return imports+"use openbase.Batch1 as L\n\n"+source;
}
for (const id of ids) writeFileSync("src/Case"+id+".antt",generate(id));
