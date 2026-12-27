// Print executable stores and symbolic post-states from the same maps.
// The definition checks the post-state, including every untouched cell.
import { type Body, world } from "./image";
import { type Cell, type Path, type Value, paths } from "./paths";

export function spec(v: Value) {
  if (v.kind === "expression") return v.spec;
  if (v.kind === "vector") return "obj";
  if (v.kind === "fn") return `fn ${v.id}`;
  if (v.kind === "bool") return `bool ${v.value}`;
  return `int ${v.spec}`;
}
export function rt(v: Value, vector = false) {
  if (v.kind === "expression") return v.rt;
  if (v.kind === "vector") return "Word::Vector";
  if (v.kind === "fn" && vector) return `Word::Func(${v.id})`;
  if (v.kind === "fn") return `Word::${v.tag}`;
  if (v.kind === "bool") return `Word::Bool(${v.value})`;
  return `Word::Int(${v.rt})`;
}
function side(place: string, xs: Map<string, Cell>) {
  return [...xs.values()].filter(c => c.place === place);
}
export function stores(place: string, p: Path) {
  return side(place, p.writes).reduce((s, c) =>
    `(set ${s} ${c.index} (some (${spec(c.value)})))`, place);
}
export function listOf(n: number, place: string, p: Path) {
  const inputs = side(place, p.inputs);
  if (!inputs.length) return `(cells ${n} ${place}c)`;
  const cells = Array.from({ length: n }, (_, i) => {
    const v = inputs.find(c => c.index === i)?.value;
    return v ? `some (${spec(v)})` : place + "c" + ".1".repeat(i) + ".0";
  });
  return `[ ${cells.join(", ")} ]`;
}
export function expose(n: number, place: string, p: Path, index: number) {
  const eqs: string[] = [
    `let ${place}c = uncells ${n} ${place} in`,
    `let ${place}e = expand ${n} ${place} pre.${index} in`,
  ];
  const facts: string[] = [];
  [...p.inputs.values()].forEach((c, i) => {
    if (c.place !== place) return;
    const ref = place + "c" + ".1".repeat(c.index) + ".0";
    facts.push("e" + i);
    eqs.push(`let e${i} : ${ref} ≡ some (${spec(c.value)}) = cc (rw ${place}e at pre.${2 + i}) in`);
  });
  if (facts.length) eqs.push(`let ${place}Shape : ${place} ≡ ${listOf(n, place, p)} = ${place}e ∙ rw (${facts.join(", ")}) refl in`);
  return { eqs, name: place + (facts.length ? "Shape" : "e") };
}

const params = (ns: string[]) => ns.length ? ` (${ns.join(" ")} : ℕ)` : "";
const args = (ns: string[]) => ns.length ? " " + ns.join(" ") : "";
function pathSpec(m: Body, p: Path, i: number, ns: string[]) {
  const { slots: l, code: { length: n }, method } = m;
  const sl = expose(l, "sl", p, 0), vs = expose(n, "vs", p, 1);
  const facts = [`length sl ≡ ${l}`, `length vs ≡ ${n}`,
    ...[...p.inputs.values()].map(c => `get_elem? ${c.place} ${c.index} ≡ some (some (${spec(c.value)}))`),
    ...p.guards.map(t => `${t.spec} ≡ ${t.value}`)];
  const end = `frame ${method} ${p.end} (slots${i} sl${args(ns)}) (vals${i} vs${args(ns)})`;
  const begin = `frame ${method} ${p.start} sl vs`;
  const offer = p.back?.kind === "expression" ? `
abbrev pub offer${i} : ${"ℕ → ".repeat(ns.length)}Val
offer${i}${args(ns)} = ${spec(p.back)}
` : "";
  const result = p.back ? `Return (${end}) (${spec(p.back)})` : "Unit {0}";
  const proof = [...sl.eqs, ...vs.eqs];
  const terms: string[] = [];
  let last = 0;
  const before = `frame ${method} ${p.start} ${listOf(l, "sl", p)} ${listOf(n, "vs", p)}`;
  const path = [`let s0 = here (${before}) fs h in`];
  p.guards.forEach((g, k) => {
    const fact = `pre.${2 + p.inputs.size + k}`;
    const test = `after_test (moved ${g.at - last} s${k})`;
    if (g.equality)
      path.push(`let q${k} : cond (${g.spec}) true false ≡ ${g.value} = rw ${fact} refl in`);
    if (k + 1 < p.guards.length) path.push(`let s${k + 1} = ${test} ${g.value} in`);
    terms.push(`ap (moved ${p.moves - g.at - 1}) (ap (${test}) ${g.equality ? "q" + k : fact})`);
    last = g.at + 1;
  });
  if (!terms.length) path.length = 0;
  path.push(terms.join(" ∙\n      ") || "refl");
  const types = "List Cell → List Cell → " + "ℕ → ".repeat(ns.length);
  const header = `(sl vs : List Cell)${params(ns)}`;
  const use = `sl vs${args(ns)}`;
  let back = "";
  if (p.back) {
    const data = `slc vsc${args(ns)}`;
    back = `
back${i} : (slc : Cells ${l}) (vsc : Cells ${n})${params(ns)} →
    let sl = ${listOf(l, "sl", p)} in let vs = ${listOf(n, "vs", p)} in
    ${result}
back${i} ${data} [] h = refl
back${i} ${data} (f ∷ fs) h = refl
`;
  }
  return `
-- pc ${p.start} to pc ${p.end}, ${p.moves} moves${p.back ? " before return" : ""}.
abbrev pub Pre${i} : ${types}Type 0
Pre${i} ${use} =
  ${facts.map(s => "(" + s + ")").join(" ×\n  ")}

abbrev pub slots${i} : List Cell → ${"ℕ → ".repeat(ns.length)}List Cell
slots${i} sl${args(ns)} = ${stores("sl", p)}

abbrev pub vals${i} : List Cell → ${"ℕ → ".repeat(ns.length)}List Cell
vals${i} vs${args(ns)} = ${stores("vs", p)}
${offer}${back}
pub valid${i} : ${header} → Pre${i} ${use} →
    Path (${begin}) ${p.moves} (${end}) ×
    ${result}
valid${i} ${use} pre =
  ${proof.join("\n  ")}
  rw (${sl.name}, ${vs.name})
    ((λ fs h.
      ${path.join("\n      ")}), ${p.back ? `back${i} slc vsc${args(ns)}` : "tt"})
`;
}

const slices = "sl: &mut [Option<Word>], vs: &mut [Option<Word>]";
function pathCode(m: Body, p: Path, i: number, ns: string[]) {
  const typed = ns.map(x => `, ${x}: u64`).join("");
  const stores = [...p.writes.values()].map(c =>
    `    ${c.place}[${c.index}] = Some(${rt(c.value)});`).join("\n");
  const fact = `G.Pre${i} sl.old vs.old${args(ns)}`;
  const call = ns.map(x => ", " + x).join("");
  const step = `frame ${m.method} ${p.end} sl.new vs.new`;
  const result = p.back?.kind === "expression" ? `G.offer${i}${args(ns)}` : p.back && spec(p.back);
  const back = result ? `R.Return (${step}) (${result})` : "⊤";
  return `
fn store${i}(${slices}${typed})
    requires { ${fact} }
    ensures { (sl.new ≡ G.slots${i} sl.old${args(ns)}) × (vs.new ≡ G.vals${i} vs.old${args(ns)}) }
{
${stores}
}

fn path${i}(${slices}${typed})
    requires { ${fact} }
    ensures {
        R.Path (frame ${m.method} ${p.start} sl.old vs.old) ${p.moves} (${step}) ×
        ${back}
    }
{
    store${i}(sl, vs${call});
}
`;
}

function arm(p: Path, i: number, ns: string[]) {
  const lines = [`if *pc == ${p.start} && left >= ${p.reserve} {`];
  let indent = "    ";
  function guard(text: string) {
    lines.push(indent + `if ${text} {`);
    indent += "    ";
  }
  for (const c of p.inputs.values()) guard(`let Some(${rt(c.value)}) = ${c.place}[${c.index}]`);
  for (const t of p.guards) guard(t.value ? t.rt : `!(${t.rt})`);
  lines.push(indent + `path${i}(sl, vs${ns.map(x => ", " + x).join("")});`,
    indent + `*pc = ${p.end};`,
    indent + `return (${p.moves}, ${p.back ? "Some(" + rt(p.back) + ")" : "None"});`);
  while (indent) { indent = indent.slice(4); lines.push(indent + "}"); }
  return lines.map(s => "    " + s).join("\n");
}

export function compile(m: Body) {
  if (m.vector) throw Error("needs the heap reader");
  return compileRows(m, paths(m));
}

// Callers with a checked path can skip the instruction rules.
export function compileRows(m: Body, rows: Path[], crate = "emit") {
  if (m.vector) throw Error("needs the heap reader");
  const supplied = rows.some(p => p.back?.kind === "expression");
  const terms = rows.flatMap(p => [...p.writes.values()].map(c => spec(c.value))
    .concat(p.back ? [spec(p.back)] : [])).join(" ");
  const extra = ["bit_or", "bit_xor"].filter(op => terms.includes(op)).map(op => ", " + op).join("");
  const name = m.tag!;
  const id = name.toLowerCase();
  let specText = `-- Generated from ${m.decl} by emit.ts.
from Prim.Native.Nat use ℕ, bit_and, ◌*◌, ◌%◌, ◌^◌${extra}${terms.includes(" - ") ? ", ◌-◌" : ""}
from native.Bool use eqb
from native.List use set, length, get_elem?
from std.Bool use true, false, cond
from std.List use List, [], ◌∷◌
from std.Option use some
from std.Path use ap, refl, ◌≡◌, ◌∙◌
from julia.State use Cell${supplied ? ", Val" : ""}
from julia.Rows use int, bool
from basis.Frames use frame, fn${supplied ? ", intr" : ""}
from basis.Dispatch use ${m.method}
${m.code.some(s => s.includes("'>>'")) ? "from basis.Shift use half" : ""}
from unknown.Common use moved, less, add, sub${terms.includes("at_most") ? ", at_most" : ""}
from unknown.Local use Cells, cells, uncells
from unknown.Reads use after_test
from Rattle.jump.specs.Rule use here, Path, Return, expand
`;
  let code = `//! Generated from ${m.decl} by emit.ts.
use stackless::data::Word;
${m.code.some(s => s.includes("'>>'")) ? "use stackless::half;" : ""}
${supplied ? "" : "use transcribe::bits::slt64;"}
ghost { use Rattle.${crate}.specs.${name} as G };
ghost { use Rattle.jump.specs.Rule as R };
ghost { from basis.Frames use frame };
ghost { from basis.Dispatch use ${m.method} };
ghost { from julia.Rows use int };
ghost { from unknown.Common use add, sub };
`;
  let proof = `-- Generated from ${m.decl} by emit.ts.
from RattleGenerated.Prelude use ThisTarget
mod ${name} ⦃this_target : ThisTarget⦄ where

use Rattle.${crate}.crate.needs as needs
use Rattle.${crate}.specs.${name} as G
`;
  const arms: string[] = [];
  rows.forEach((p, i) => {
    const ns = [...p.inputs.values()].flatMap(c => c.value.kind === "int" ? [c.value.rt] : []);
    specText += pathSpec(m, p, i, ns);
    code += pathCode(m, p, i, ns);
    arms.push(arm(p, i, ns));
    const goal = `rows-${id}-path${i}-returns`;
    proof += `
pub ${goal} {𝓁} : needs.${goal}-goal {𝓁}
${goal} t =
  rw (t.end-sl, t.end-vs, t.store${i}.ensures.value.0, t.store${i}.ensures.value.1)
    (G.valid${i} t.args.sl.old t.args.vs.old${args(ns.map(x => "t.args." + x))} t.requires)
`;
  });
  code += `
pub fn enter(${slices}, pc: &mut usize, left: usize) -> (usize, Option<Word>)
    ensures { R.Action (frame ${m.method} pc.old sl.old vs.old) left (frame ${m.method} pc.new sl.new vs.new) result }
{
    if sl.len() != ${m.slots} || vs.len() != ${m.code.length} { return (0, None); }
${Array.from({length:m.arity}, (_, i) => "    let Some(Word::Int(_)) = sl[" + (i+1) + "] else { return (0, None); };").join("\n")}
${arms.join("\n")}
    (0, None)
}
`;
  return { m, name, id, code, specText, proof };
}

export function table(rows: ReturnType<typeof compile>[]) {
  return `//! Generated by emit.ts. Method tags identify exact bodies in this image.
use stackless::data::{Frame, Method, Word};
${rows.map(r => "mod " + r.id + ";").join("\n")}

pub const WORLD: usize = ${world};

pub fn pick(world: usize, f: &mut Frame, left: usize) -> (usize, Option<Word>)
    ensures { specs.Pick world f.old left f.new result }
{
    if world != WORLD { return (0, None); }
    match f.method {
${rows.map(r => `        Method::${r.name} => ${r.id}::enter(&mut f.slots, &mut f.vals, &mut f.pc, left),`).join("\n")}
        _ => (0, None),
    }
}
`;
}
