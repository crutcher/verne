// Installed next to generate.ts in scratch. No method-dependent cases.
import { readFileSync, writeFileSync } from "node:fs";
import { strict as check } from "node:assert";
import { methods } from "./examples";
import { read } from "./wire";
import { names, literals, projections, tuple } from "./graph";
import { generate } from "./generate";

const w = process.env.EVAL_WORK!;
const text = (file:string) => readFileSync(file,"utf8");

// Only candidate extraction depends on the shapes here. The Rattle guard
// must establish the full build equation even for wrong candidates.
function paths(file:string, root:number) {
  const lines = text(file).split("\n");
  let i = Number(lines[0])+1;
  i += 3+Number(lines[i]);
  const ts = Array.from({length:Number(lines[i++])}, () => lines[i++].split(" ").map(Number));
  const words:bigint[] = [], values:bigint[] = [];
  function visit(j:number, p:bigint, bit:bigint) {
    check(bit < 1n<<64n);
    const [tag,x,y] = ts[j];
    if (tag===1) words[x] = bit|p;
    else if (tag===2) values[x] = bit|p;
    else if (tag===3) {
      visit(x, p, bit*2n);
      visit(y, p|bit, bit*2n);
    } else check.equal(tag,0);
  }
  visit(root,0n,1n);
  return {words,values};
}

for (const [,name] of methods) {
  if (process.argv[2] && process.argv[2]!==name) continue;
  const wire = w+"/"+name+".wire";
  generate(name,wire);
  const bs = read(wire);
  const width = Math.max(...bs.map(b=>b.width));
  const [m,j,...xs] = projections(width+2);
  const output = tuple(Array(width+2).fill("u64"));
  const args = names(bs[0]), vars = args.join(" ");
  const {words,values} = paths(wire,bs[0].state);
  check.equal(words.length,args.length+1);
  check.equal(values.length,2);
  const append = (path:string, f:(s:string)=>string) => {
    const file = name+"/"+path;
    writeFileSync(file, f(text(file)));
  };

  // A switch over the block, checked by reduction against the very
  // same rebuild used by Agrees, including its out-of-range default.
  const state = (b:number, width:number) =>
    `(build (regs [ count${xs.slice(0,width).map(x=>", "+x).join("")} ] [ heap, caller ]) (row rows ${b}))`;
  const pick = bs.reduceRight((rest,b,i) =>
    `cond (eqb tag ${i}) ${state(b.state,b.width)} (\n    ${rest})`,state(bs[0].state,0));
  const suc = (n:number,t:string) => "(suc ".repeat(n)+t+")".repeat(n);
  const cases = Array.from({length:bs.length+1},(_,i) =>
    `materialized rows count heap caller r ${suc(i,i===bs.length?"k":"zero")} = ${i===bs.length?"grind":"refl"}`).join("\n");
  const reconstruct = (b:number,width:number) =>
    `gate::restore(&gate::row(rows, ${b}), [count${xs.slice(0,width).map(x=>", "+x).join("")}].as_slice(), [heap.clone(), caller.clone()].as_slice())`;
  const blocks = bs.map((b,i)=>`    if ${j} == ${i} {
        return ${reconstruct(b.state,b.width)};
    }`).join("\n");
  const binder = ["count",...args];
  const keep = binder.length;
  const fields = binder.map((_,i)=>"a."+i);
  const places = binder.map((x,i)=>`    let ${x} = gate::word(v, ${words[i]})?;`).join("\n");

  // A positive answer includes *all* hidden moves, not just the last state.
  append("specs/Lib.antt", s => s.replace("abbrev pub Output", `from Prim.Native.Nat use zero
from native.Bool use eqb
from std.List use List
from std.Option use Option, some, none
from std.Path use subst, ap
from machine.Core use V, Code, num
from melted.Tree use Tree, build
from melted.Check use Checked
from melted.Watch use watch, silently
from melted.Silent use Goes
from melted.Theorem use Within
from Rattle.gate.specs use context, regs, row

abbrev pub Output`) + `
abbrev pub decoded : List Tree → ℕ → V → V → Output → ℕ → V
decoded rows count heap caller r tag =
    ${pick}

pub materialized : (rows : List Tree) (count : ℕ) (heap caller : V) (r : Output) (tag : ℕ) →
    decoded rows count heap caller r tag ≡
    build (load (context rows count heap caller)
      (take (nth 0 [ ${bs.map(b=>b.width).join(", ")} ] tag) ${literals(xs)}))
      (nth (block0 (context rows count heap caller)) (graph (context rows count heap caller)) tag).state
${cases}

abbrev pub Entry : List Tree → V → Option (${"ℕ × ".repeat(keep)}V × V) → Type 0
Entry rows v none = Unit {0}
Entry rows v (some a) =
    build (regs [ ${fields.join(", ")} ] [ a.${keep}, a.${keep+1} ]) (row rows ${bs[0].state}) ≡ v

abbrev pub Safe : List Tree → ℕ → V → Option (ℕ × V) → Type 0
Safe rows n v none = Unit {0}
Safe rows n v (some z) = (step see : Code) (q w : V) →
    Checked (watch step see w) q (graph (context rows 0 (num 0) (num 0))) →
    Within (Goes step see q w) n v (record { moves = z.0; state = z.1 })

pub sound : (rows : List Tree) (n : ℕ) (v : V) (count ${vars} : ℕ) (heap caller : V) (r : Output) (y : V) →
    build (regs [ count, ${args.join(", ")} ] [ heap, caller ]) (row rows ${bs[0].state}) ≡ v →
    Agrees n ${vars} r → y ≡ decoded rows count heap caller r ${j} →
    Safe rows n v (some (${m}, y))
unfolding rebuild
sound rows n v count ${vars} heap caller r y e h a step see q w ok =
  let c = context rows count heap caller in
  let input = load c ${literals(args)} in
  let out : Stop = record { moves = ${m}; state = y } in
  let same : rebuild r c ≡ out =
        ap (λ z. record { moves = ${m}; state = z }) (sym (a ∙ materialized rows count heap caller r ${j})) in
  subst (λ u. Within (Goes step see q w) n u out) e
    (subst (Within (Goes step see q w) n (build input (block0 c).state)) (exact n ${vars} r h c ∙ same)
      (silently step see q w (graph c) ok 0 (block0 c) refl input tt (suc n) n))
`);
  append("src/lib.rt", s => s.replace("pub fn "+name, `use checker::Tree;
use one::V;
use std::rc::Rc;

pub fn ${name}`) + `
fn exit(rows: &[Rc<Tree>], count: u64, heap: &Rc<V>, caller: &Rc<V>, r: ${output}) -> Rc<V>
    ensures { result ≡ specs.decoded rows.now count heap.now caller.now r ${j} }
{
${blocks}
    ${reconstruct(bs[0].state,0)}
}

pub fn enter(rows: &[Rc<Tree>], v: &Rc<V>) -> Option<(${"u64, ".repeat(keep)}Rc<V>, Rc<V>)>
    ensures { specs.Entry rows.now v.now result }
{
${places}
    let heap = gate::peek(v, ${values[0]}, 63)?;
    let caller = gate::peek(v, ${values[1]}, 63)?;
    if !gate::fits(&gate::row(rows, ${bs[0].state}), v, [${binder.join(", ")}].as_slice(), [heap.clone(), caller.clone()].as_slice()) {
        return None;
    }
    Some((${binder.join(", ")}, heap, caller))
}

pub fn attempt(rows: &[Rc<Tree>], n: u64, v: &Rc<V>) -> Option<(u64, Rc<V>)>
    ensures { specs.Safe rows.now n v.now result }
{
    let Some((${binder.join(", ")}, heap, caller)) = enter(rows, v) else { return None; };
    let r = ${name}(n, ${args.join(", ")});
    let y = exit(rows, count, &heap, &caller, r);
    Some((${m}, y))
}
`);
  append("BUILD.bazel", s=>s.replace('deps = [', `deps = [
        "//docs/frontier/rfc02/melt-rattle/gate",
        "//docs/frontier/rfc02/melt-proof/checker",
        "//docs/frontier/rfc02/one-evaluator:one",
        `));
  append("proofs/Lib.antt", s => s.replace("pub from Rattle.core", `from Rattle.${name}.crate.needs use attempt-returns-goal
from std.Path use subst
pub from Rattle.core`) + `
pub attempt-returns {𝓁} : attempt-returns-goal {𝓁}
attempt-returns t =
  let a = t.in-Some.field-0 in
  let e = subst (S.Entry t.args.rows.now t.args.v.now) t.in-Some.is t.enter-count.ensures.value in
  S.sound t.args.rows.now t.args.n t.args.v.now ${fields.join(" ")} a.${keep} a.${keep+1}
    t.${name}-r.result t.exit-y.result e t.${name}-r.ensures.value t.exit-y.ensures.value
`);
}
