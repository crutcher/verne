// The program in the contract is the wire program. Instructions here do
// not go through the instruction selector that writes the Rattle code.
import type { Block, Body, Word } from "./wire";

export const list = (xs: string[]) => xs.length ? "[ " + xs.join(", ") + " ]" : "[]";
export const indices = (n: number) => Array.from({length:n}, (_, i) => i+1);
export const names = (b: Block) => indices(b.width).map(i => "x" + i);
export const literals = (xs: string[]) => list(xs.map(x => "lit " + x));

// Use ordinary product types even when there are many old SSA words.
export function tuple(xs: string[], sep = ", ") {
  const group = (ys: string[]) => "(" + ys.join(sep) + ")";
  checkWidth(xs.length);
  return xs.length <= 8 ? group(xs) : group(groups(xs).map(group));
}
function checkWidth(n:number) {
  if (n > 64) throw Error("too many registers");
}
function groups(xs: string[]) {
  const k = Math.ceil(xs.length / 8), size = Math.floor(xs.length/k);
  return Array.from({length:k}, (_,i) => xs.slice(i*size + Math.min(i,xs.length%k),
    (i+1)*size + Math.min(i+1,xs.length%k)));
}
export function projections(n: number) {
  if (n<=8) return Array.from({length:n}, (_,i)=>"r."+i);
  return groups(Array(n).fill("")).flatMap((xs,i)=>xs.map((_,j)=>`r.${i}.${j}`));
}

const word = (x: Word) => (typeof x === "number" ? "reg " : "lit ") + x;
export function body(b: Body): string {
  switch (b.tag) {
    case "equal": return `scan ${b.dest} C.textEq ${b.tree} (unnum ${b.dest} ${b.value} (${body(b.rest)}))`;
    case "leave": return "leave";
    case "jump": return `jump ${b.cost} ${b.to} ${list(b.args.map(word))} [ any 0 ]`;
    case "down": return `down ${b.a} ${b.r} (\n    ${body(b.zero)}) (\n    ${body(b.succ)})`;
    case "arith": return `arith ${b.r} ops.${b.op} (${word(b.a)}) (${word(b.b)}) (${body(b.rest)})`;
  }
}
function evidence(b: Body, trial: boolean): string {
  switch (b.tag) {
    case "equal": return evidence(b.rest, trial);
    case "jump": return trial ? "tt" : "omega";
    case "leave": return "tt";
    case "down": return `(${evidence(b.zero, trial)}, ${evidence(b.succ, trial)})`;
    case "arith": return evidence(b.rest, trial);
  }
}

export function graph(blocks: Block[], trial = false) {
  const data = blocks.map((b,i) => `abbrev pub block${i} : Context → Block
block${i} c = record { state = c.state ${b.state}; facts = []; body =
  ${body(b.body)} }
`).join("\n");
  const strict = blocks.reduceRight((rest,b) => `(${evidence(b.body,false)}, ${rest})`, "tt");
  return `-- Generated from the very rows consumed by the graph checker.
from Prim.Native.Nat use ℕ
from std.List use [], ◌∷◌
from melted.Tree use lit, reg, any${trial ? ", Regs" : ""}
from melted.Residual use Program, Block, arith, down, jump, leave${trial ? ", walk" : ""}
from compiler.Words use Context
from compiler.Budget use Strict
use ops
${trial ? "from compiler.Print use run, emit, correct\nfrom std.Path use ◌≡◌" :
  blocks.some(b=>b.body.tag==="equal") ? "use machine.Core as C\nfrom melted.Tree use nat, pair, known\nfrom melted.Residual use scan, unnum\n" : "\n"}

${data}
abbrev pub graph : Context → Program
graph c = ${list(blocks.map((_,i) => "block"+i+" c"))}

pub strict : (c : Context) → Strict (graph c)
strict c = ${strict}
${trial ? blocks.map((b,i)=>`
pub trial${i} : (c : Context) (s : Regs) (n : ℕ) →
    run (emit (block${i} c).body s) ≡ walk n (block${i} c).body s
trial${i} c = correct (block${i} c).body ${evidence(b.body,true)}
`).join("") + "\n" : ""}`;
}
