// Compile the opcode trees of the accepted graphs. Every distinct suffix
// gets a Rattle type for its operands and two functions. bind checks the
// shape once, walk runs it with direct calls. Neither needs a wire decoder.
import { strict as check } from "node:assert";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const here = import.meta.dir;
const work = process.env.EVAL_WORK!;
const pkg = "//docs/frontier/rfc02/melt-rattle";
export const arithmetic = ["Add","Sub","Mul","Div","Mod","Pow","Max","Min","Xor","And","Or","Log","Cmp"];
export const native = ["AtIndex","AtKey","FirstIn","TextEq","FullPrefix","OwnName","NoRemovals","TypeEq",
  "ValEq","Append","Contains","Alike","Members","OtherMethod","Shortlist","Length","Given","Used",
  "Exported","Side","Put","Free","Union","Give"];
const logic = ["atIndex","atKey","firstInOp","textEq","fullPrefix","ownName","noRemovals","typeEq",
  "valEq","appendOp","containsOp","alikeOp","membersOp","otherMethod","shortlist","lengthOp","givenOp",
  "usedOp","exportedOp","sideOp","putOp","freeOp","unionOp","giveOp"];
export const instruction = ["Leave","Jump","Down","Arith","Scan","Unpair","Unnum","Verify"];
const lower = (s: string) => s[0].toLowerCase() + s.slice(1);
export type Path = { id: number; tag: number; op: number; kids: number[] };
export const paths: Path[] = [];
const pool = new Map<string,number>();

function shape(line: string) {
  const row = line.split(" ").map(Number);
  let at = 0;
  function take() {
    const n = row[at++];
    check(Number.isSafeInteger(n) && n >= 0);
    return n;
  }
  function skip(n: number) { at += n; check(at <= row.length); }
  function parse(): number {
    const tag = take();
    let op = -1;
    const kids: number[] = [];
    switch (tag) {
      case 0: break;
      case 1: skip(2); skip(2 * take()); skip(take()); break;
      case 2: skip(2); kids.push(parse(), parse()); break;
      case 3: skip(1); op = take(); check(arithmetic[op]); skip(4); break;
      case 4: skip(1); op = take(); check(native[op]); skip(1); break;
      case 5: skip(3); break;
      case 6: skip(2); break;
      case 7: op = take(); check(native[op]); skip(2); break;
      default: throw Error("unrecognised instruction " + tag);
    }
    if (tag > 2) kids.push(parse());
    const key = [tag,op,...kids].join("/");
    if (!pool.has(key)) {
      const id = paths.length;
      pool.set(key,id);
      paths.push({ id, tag, op, kids });
    }
    return pool.get(key)!;
  }
  skip(1);
  skip(take() * 2);
  const id = parse();
  check.equal(at, row.length);
  return id;
}

export type Method = { key: string; name: string; roots: number[] };
export function collect(): Method[] {
  const picks = JSON.parse(readFileSync(work + "/picks.json", "utf8"));
  return picks.map(({ key, name, blocks }: {key: string; name: string; blocks: number}) => {
    const ls = readFileSync(work + "/" + key + ".wire", "utf8").split("\n");
    let i = 1 + Number(ls[0]);
    i += 3 + Number(ls[i]);
    i += 1 + Number(ls[i]);
    check.equal(Number(ls[i]), blocks);
    return { key, name, roots: ls.slice(i + 1, i + 1 + blocks).map(shape) };
  });
}

export function crate(name: string, rt: string, deps: string[], specs = "", inv = "", proofs = "") {
  const dir = here + "/" + name;
  function save(file: string, data: string) {
    mkdirSync(dir + "/" + file.split("/")[0], {recursive:true});
    writeFileSync(dir + "/" + file, data);
  }
  const header = (k: string) => `from RattleGenerated.Prelude use ThisTarget
mod ${k} ⦃this_target : ThisTarget⦄ where

`;
  save("src/lib.rt", `//! Generated from checked graphs. See melt-rattle/README.md.
#![targets("x86_64-linux")]
#![total]
#![never_panics]

${rt}`);
  if (specs) save("specs/Lib.antt", specs);
  if (inv) save("proofs/Invariants.antt", header("invariants") + inv);
  save("proofs/Lib.antt", header("proofs") + (proofs ||
    "pub from Rattle.core.specs.Lemmas.Auto use auto as default_tactic\n"));
  writeFileSync(dir + "/BUILD.bazel", `load("@rattle//bazel:rules.bzl", "rattle_library")

rattle_library(
    name = "${name}",
    logic = "//docs/frontier/rfc02/melt-proof/checker:logic",
    visibility = ["${pkg}:__subpackages__"],
    deps = [
        "//crates/math/nat",
        "//docs/frontier/rfc02/melt-proof/checker",
        "//docs/frontier/rfc02/one-evaluator:one",
        "//docs/frontier/rfc02/one-evaluator/arithmetic",
        "@rattle//library/std",
        "${pkg}/frames",
${deps.map(d => `        "${pkg}/${d}",`).join("\n")}
    ],
)
`);
}

// Keep the verifier's context small, even for large store updates.
const pageSize = 28;
export const page = (id: number) => "paths" + Math.floor(id / pageSize);
export const qualify = (id: number, name: string) => page(id) + "::" + name + id;
function generate(p: Path, deps: Set<string>) {
  const { id, tag, op, kids } = p;
  function call(n: number, name: string) {
    const j = kids[n];
    if (page(j) === page(id)) return name + j;
    deps.add(page(j));
    return qualify(j, name);
  }
  const kind = instruction[tag];
  if (!tag) return `
// A handoff has no operands.
pub fn bind${id}(b: &Body) -> Option<()>
    ensures { result ≡ None ⊎ b.now ≡ B.leave }
{
    let Body::Leave = b else { return None; };
    Some(())
}
`;
  const fields: string[] = [], args: string[] = [], reads: string[] = [], model: string[] = [];
  const field = (x: string, type: string, v = "*" + x) => {
    fields.push(x + ": " + type);
    args.push(x);
    reads.push(x + ": " + v);
    model.push(x);
  };
  const index = (x: string) => field(x, "u64");
  const tree = (x: string) => field(x, "Rc<Tree>", x + ".clone()");
  const scan = () => { args.push("Native::" + native[op]); model.push("C." + logic[op]); };
  function next(x: string, n: number) {
    if (paths[kids[n]].tag === 0) {
      field(x, "()", `${call(n,"bind")}(${x}.as_ref())?`);
      model[model.length - 1] = "B.leave";
    } else {
      field(x, `Box<${call(n,"P")}>`, `Box::new(${call(n,"bind")}(${x}.as_ref())?)`);
    }
  }
  const go = (s: string, n = 0, x = "next") => paths[kids[n]].tag === 0 ? "None" :
    `${call(n,"walk")}(k.${x}.as_ref(), n, ${s})`;
  let code: string;
  switch (kind) {
    case "Jump":
      index("moves"); field("block","usize");
      field("ns","Vec<Word>","frames::copy_words(ns)");
      field("vs","Vec<Rc<Tree>>","frames::copy_trees(vs)");
      code = "Some(Jump { moves: k.moves, block: k.block, regs: frames::enter(&s, &k.ns, &k.vs) })";
      break;
    case "Down":
      index("src"); index("dst"); next("left",0); next("right",1);
      code = `let x = frames::number(&s, k.src);
    if x.is_zero() { return ${go("s",0,"left")}; }
    let y = x.sub(&Nat::from_u64(1));
    ${go("frames::set_num(s, k.dst, y)",1,"right")}`;
      break;
    case "Arith":
      index("dst");
      args.push("Op::" + arithmetic[op]); model.push("O." + lower(arithmetic[op]) + "N");
      for (const x of ["a","b"]) field(x,"Word",`frames::copy_word(${x})`);
      code = `let x = arithmetic::calc(Op::${arithmetic[op]}, &frames::word(&s, &k.a), &frames::word(&s, &k.b))?;
    ${go("frames::set_num(s, k.dst, x)")}`;
      break;
    case "Scan":
      index("dst"); scan(); tree("env");
      code = `let x = checker::shortcut(Native::${native[op]}, frames::build(&s, k.env.as_ref()))?;
    ${go("frames::set_val(s, k.dst, x)")}`;
      break;
    case "Verify":
      scan(); tree("env"); tree("expected");
      code = `let x = checker::shortcut(Native::${native[op]}, frames::build(&s, k.env.as_ref()));
    if !frames::agrees(x, frames::build(&s, k.expected.as_ref())) { return None; }
    ${go("s")}`;
      break;
    case "Unpair":
      index("src"); index("l"); index("r");
      code = `let v = frames::value(&s, k.src);
    let V::Pair(a, b) = v.as_ref() else { return None; };
    let left = frames::set_val(s, k.l, a.clone());
    ${go("frames::set_val(left, k.r, b.clone())")}`;
      break;
    case "Unnum":
      index("src"); index("dst");
      code = `let v = frames::value(&s, k.src);
    let V::Num(x) = v.as_ref() else { return None; };
    ${go("frames::set_num(s, k.dst, x.clone())")}`;
      break;
    default: throw Error(kind);
  }
  if (tag > 2) next("next",0);
  const lambda = fields.length ? "λ " + fields.map(f => f.split(":")[0]).join(" ") + ". " : "";
  const params = args.length ? "(" + args.join(", ") + ")" : "";
  return `
#[derive(Drop)]
pub struct P${id} { ${fields.join(", ")} }

impl Model for P${id} {
    ghost Value = { B.Body };
    ghost P${id} = { ${lambda}${["B." + lower(kind), ...model].join(" ")} };
}

pub fn bind${id}(b: &Body) -> Option<P${id}>
    ensures { result ≡ None ⊎ result ≡ Some b.now }
{
    let Body::${kind}${params} = b else { return None; };
    Some(P${id} { ${reads.join(", ")} })
}

pub fn walk${id}(k: &P${id}, n: u64, s: Frame) -> Option<Jump>
    ensures { result ≡ B.walk n k.now s }
{
    ${code}
}
`;
}

export function pages() {
  for (let i = 0; i < paths.length; i += pageSize) {
    const deps = new Set<string>();
    const rt = `use core::marker::Model;
use std::rc::Rc;
use checker::{Body, Tree, Word};
use frames::{Frame, Jump};
use arithmetic::Op;
use nat::Nat;
use one::{Native, V};

ghost { use melted.Residual as B };
ghost { use machine.Core as C };
ghost { use ops as O };
` + paths.slice(i,i+pageSize).map(p => generate(p, deps)).join("");
    crate(page(i),rt,[...deps]);
  }
}

if (import.meta.main) {
  const ms = collect();
  console.log(ms.length, "methods", paths.length, "suffixes");
  pages();
}
