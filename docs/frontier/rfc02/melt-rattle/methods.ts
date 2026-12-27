// A method has its own block types and dispatch. The letters used when
// loading a method name its compiled paths, in program order.
import { strict as check } from "node:assert";
import { collect, crate, page, pages, paths, qualify, type Method } from "./paths";

function method({name, key, roots}: Method) {
  const ids = [...new Set(roots)];
  check(ids.length <= 26);
  const layout = roots.map(id => 65 + ids.indexOf(id));
  const variants = ids.map(id => paths[id].tag ? `Path${id}(Box<${qualify(id,"P")}>),` : "Handoff,");
  const models = ids.map(id => paths[id].tag ? `ghost Path${id} = { λ b. b };` : "ghost Handoff = { B.leave };");
  const binders = ids.map((id,i) => {
    const load = qualify(id,"bind") + "(b)?";
    return `${65+i} => ` + (paths[id].tag ? `Some(Path::Path${id}(Box::new(${load}))),` :
      `{ ${load}; Some(Path::Handoff) }`);
  });
  const steps = ids.map(id => paths[id].tag ?
    `Path::Path${id}(k) => ${qualify(id,"walk")}(k.as_ref(), n, s),` : "Path::Handoff => None,");
  const rt = `use core::marker::Model;
use std::rc::Rc;
use checker::{Block, Body, Facts, Plan, Ticket, Tree};
use frames::{Frame, Jump, Stop};
use one::{Code, V};
use nat::Nat;

ghost { use melted.Residual as B };
ghost { use melted.Check as G };
ghost { use Rattle.frames.specs.Drive as D };
ghost { from Prim.Native.Nat use suc };

#[derive(Drop)]
enum Path {
    ${variants.join("\n    ")}
}

impl Model for Path {
    ghost Value = { B.Body };
    ${models.join("\n    ")}
}

fn layout() -> &'static [u8]
    ensures { result.now ≡ specs.order }
{
    b"${String.fromCharCode(...layout)}"
}

fn bind(id: u8, b: &Body) -> Option<Path>
    ensures { result ≡ None ⊎ result ≡ Some b.now }
{
    match id {
        ${binders.join("\n        ")}
        _ => None,
    }
}

fn walk(path: &Path, n: u64, s: Frame) -> Option<Jump>
    ensures { result ≡ B.walk n path.now s }
{
    match path {
        ${steps.join("\n        ")}
    }
}

#[derive(Drop)]
struct Entry {
    state: Rc<Tree>,
    facts: Rc<Facts>,
    body: Path,
}

impl Model for Entry {
    ghost Value = { B.Block };
    ghost Entry = { λ state facts body. record { state = state; facts = facts; body = body } };
}

#[derive(Drop)]
pub struct Method {
    blocks: Vec<Entry>,
}

impl Model for Method {
    ghost Value = { B.Program };
    ghost Method = { λ blocks. blocks };
}

fn assemble(p: &[Block], ids: &[u8]) -> Option<Method>
    ensures { result ≡ None ⊎ result ≡ Some p.now }
{
    if p.len() != ids.len() { return None; }
    let mut out = Vec::new();
    for b in p {
        let id = ids.get(out.len())?;
        let body = bind(*id, &b.body)?;
        out.push(Entry { state: b.state.clone(), facts: b.facts.clone(), body });
    }
    Some(Method { blocks: out })
}

/// Validate the untrusted operands and evidence once, before any calls.
pub fn link(c: &Rc<Code>, q: &Rc<V>, p: &[Block], bank: &[Ticket], ws: &[Plan]) -> Option<Method>
    ensures exact { result ≡ None ⊎ result ≡ Some p.now }
    ensures checked { result ≡ Some p.now → G.Checked c.now q.now p.now }
{
    if !checker::verdict(c, q, p, bank, ws) { return None; }
    assemble(p, layout())
}

fn finish(b: &Entry, s: &Frame, moves: u64) -> Stop
    ensures { result ≡ D.stop moves b.now s.now }
{
    Stop { moves, state: frames::build(s, b.state.as_ref()) }
}

fn drive(p: &[Entry], start: &Entry, initial: Frame, total: u64) -> Stop
    ensures { result ≡ B.exec p.now (suc total) total start.now initial }
{
    let mut b = start;
    let mut s = initial;
    let mut g = (total as u128) + 1;
    let mut n = total;
    'trip: loop {
        prove! { D.Rule p.now total g n b.now s };
        if g == 0 { return finish(b, &s, total - n); }
        let Some(j) = walk(&b.body, n, frames::keep(&s)) else {
            return finish(b, &s, total - n);
        };
        if n < j.moves { return finish(b, &s, total - n); }
        let Some(d) = p.get(j.block) else {
            return finish(b, &s, total - n);
        };
        b = d;
        s = j.regs;
        n -= j.moves;
        g -= 1;
    }
}

/// Run the linked graph for ${name}. The result includes the whole state.
pub fn ${key}(m: &Method, budget: u64, args: Frame) -> Stop
    ensures { result ≡ D.run m.now budget args }
{
    let Some(start) = m.blocks.get(0) else {
        return Stop { moves: 0, state: Rc::new(V::Num(Nat::zero())) };
    };
    drive(&m.blocks, start, args, budget)
}
`;

  const specs = `from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌

unfoldable pub order : List ℕ
order = [ ${layout.join(", ")} ]
`;
  const inv = `from Rattle.${key}.crate.given use drive-given, assemble-given
from Prim.Native.Nat use ◌≤◌, suc
from std.List use ◌++◌
from std.Path use ◌≡◌
from Rattle.frames.specs.Drive use rest
from melted.Residual use exec

abbrev pub assemble {𝓁} : assemble-given {𝓁, _}
assemble = record {
  loop-b = λ t. t.out ++ t.b-iterator ≡ t.p.now;
}

abbrev pub drive {𝓁} : drive-given {𝓁, _}
drive = record {
  trip = λ t. (t.n ≤ t.total) ×
    (rest t.p.now t.total t.g t.n t.b.now t.s ≡
      exec t.p.now (suc t.total) t.total t.start.now t.args.initial);
  trip-measure = λ t. t.g;
}
`;
  const proofs = `from Rattle.core.specs.Lemmas.Auto use with_elements
from Rattle.frames.specs.Drive use step, start
from Rattle.${key}.crate.needs use drive-prove-goal, layout-returns-goal
from Rattle.${key}.specs use order
from std.Path use refl
from std.List use append-nil, append_assoc
from native.List use get_elem?-eq-none

pub ruleset default_tactic = (with_elements, append-nil, append_assoc, get_elem?-eq-none, start)

pub layout-returns {𝓁} : layout-returns-goal {𝓁}
unfolding order
layout-returns h = refl

pub drive-prove {𝓁} : drive-prove-goal {𝓁}
drive-prove h = step h.args.p.now h.args.total h.trip.g h.trip.n h.trip.b.now h.trip.s h.trip.invariant.0
`;
  crate(key,rt,[...new Set(ids.map(page))],specs,inv,proofs);
}

const ms = collect();
pages();
for (const m of ms) method(m);
console.log(ms.length, "methods", paths.length, "suffixes");
