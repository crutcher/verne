// A jump spanning a whole call. Keep the event, argument tags,
// value and price in the contract. The verdict checks both expressions.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { atom, check, group, part, show, terms, type Term } from "../../plain-rattle/tools/plain";

const read = (p: string) => readFileSync(p, "utf8");
const write = (p: string, s: string) => writeFileSync(p, s);
const known = new Map([["Int","i"],["UInt64","bits UInt64"],["Bool","bool"],["Char","bits Char"]]);
const vector = "Vector{Int}";

// A world number or function ID from the installed table would refer
// to a different history. Read both identifiers from this export.
function select(path: string, source: string, line: string, name: string) {
  const image = read(path);
  check(!image.includes("-- Programs that are left out:"), "incomplete export");
  const key = name + "‹" + basename(source).replaceAll(".", "·").replaceAll(" ", "_") + ":" + line + "›";
  const bodies = image.split("\n\n").filter(b => b.includes("\n" + key) && b.includes("body = some"));
  check(bodies.length === 1, "expected one exported body for " + key);
  const receiver = part(bodies[0]!, /\(typ typeof⟨([^⟩]+)⟩\)/);
  const id = image.split("\n").find(l => l.startsWith("typeof⟨" + receiver + "⟩ = named "))?.split(" ")[3];
  const event = image.split("\n").find(l => l.startsWith("  adds ") && l.trim().split(/[, ]+/)[1] === key)?.split("-- ")[1];
  check(id && event && /^\d+$/.test(id) && /^\d+$/.test(event), "missing receiver or method event");
  return { id: Number(id), event: Number(event) };
}

export function call(path: string, file: string, line: string, name: string, types: string[], proof?: string) {
  const image = basename(path, ".antt"), dir = resolve(dirname(path), "..");
  check(/^\w+\.antt$/.test(basename(path)) && basename(dirname(path)) === "src", "expected src/Image.antt");
  const { id, event } = select(path, file, line, name);
  check(types.every(t => t === vector || known.has(t)), "unsupported input type");
  check(types.filter(t => t === vector).length <= 1, "whole-call compiler takes at most one vector");
  if (!proof) {
    console.log("Selected event", event, "for function", id, "in", image, "(selection only)");
    return;
  }
  check(/^[A-Z]\w*$/.test(proof), "expected a proof module name");
  generate(dir, image, proof, types, id, event);
  const result = Bun.spawnSync(["bash", resolve(import.meta.dir, "direct.sh"), dir + "/binary"],
    { cwd: dir, stdout: "inherit", stderr: "inherit" });
  if (!result.success || !existsSync(dir + "/binary/instant")) throw Error("Rattle refused the generated jump");
  console.log("Rattle verdict for", image, "event", event);
}
export function compile(tree: Term, names: string[]): string {
  const recur = (v: Term) => compile(v,names);
  if (typeof tree === "string") {
    if (names.includes(tree) || tree === "true" || tree === "false") return tree;
    if (/^\d+$/.test(tree) && BigInt(tree) < (1n << 64n)) return tree + "u64";
  } else {
    const [x,y,z,w] = tree;
    if (tree.length === 1) return recur(x!);
    if (x === "len" && y === "xs0") return "size(xs0)";
    if (x === "get_word" && y === "xs0") return `word(xs0, ${recur(z!)})`;
    if (tree.length === 4 && x === "cond") {
      if (z === "true" && w === "false") return recur(y!);
      // The definition gives zero for an oversized shift. Keep that
      // guard, including the equality case, when using a machine shift.
      if (z === "0" && Array.isArray(y) && y[0] === "leb" && y[1] === "64" && Array.isArray(w)) {
        const k = y[2]!;
        if (w[1] === "/" && show(w[2]!) === "(2 ^ " + show(k) + ")")
          return `right(${recur(w[0]!)}, ${recur(k)})`;
        if (w[1] === "%" && show(w[2]!) === "(2 ^ 64)" && Array.isArray(w[0]) &&
            w[0][1] === "*" && show(w[0][2]!) === "(2 ^ " + show(k) + ")")
          return `left(${recur(w[0][0]!)}, ${recur(k)})`;
      }
      return `(if ${recur(y!)} { ${recur(z!)} } else { ${recur(w!)} })`;
    }
    if (tree.length === 3) {
      if (x === "lifted" && y === "64") return `${recur(z!)}.wrapping_add(1u64 << 63)`;
      if (x === "less" || x === "at_most")
        return `(${recur(y!)}.wrapping_add(1u64 << 63) ${x === "less" ? "<" : "<="} ${recur(z!)}.wrapping_add(1u64 << 63))`;
      if (x === "add" || x === "sub") return `${recur(y!)}.wrapping_${x}(${recur(z!)})`;
      if (y === "/" || y === "+") return `(${recur(x!)} ${y} ${recur(z!)})`;
      if (y === "-" && x === String(2n ** 64n - 1n)) return `(${recur(x)} - ${recur(z!)})`;  // `~`: never below zero
      if (y === "%" && show(z!) === "(2 ^ 64)" && Array.isArray(x) &&
          x[1] === "-" && show(x[0]!) === "(2 ^ 64)")
        return `0u64.wrapping_sub(${recur(x[2]!)})`;
      if (y === "%" && show(z!) === "(2 ^ 64)" && Array.isArray(x) && x[1] === "*")
        return `${recur(x[0]!)}.wrapping_mul(${recur(x[2]!)})`;
      const op = new Map([["eqb", "=="], ["ltb","<"], ["leb","<="], ["bit_and","&"], ["bit_or","|"], ["bit_xor","^"]]).get(String(x));
      if (op) return `(${recur(y!)} ${op} ${recur(z!)})`;
    }
  }
  throw Error("unsupported word expression " + show(tree).slice(0, 120));
}

// Pair the leaves of the result and cost trees. Accumulate literal
// costs on the route to each leaf.
function expression(source: string, names: string[], reader: boolean) {
  let tag = "", error = "";
  function walk(tree: Term[], ticks: Term[], spent: number): string {
    const [k,b,l,r] = tree;
    if (ticks[1] === "+" && /^\d+$/.test(String(ticks[0])))
      return walk(tree, group(ticks[2]!), spent + Number(ticks[0]));
    if (k === "cond") {
      check(ticks[0] === "cond" && show(ticks[1]!) === show(b!), "cost branch differs");
      const yes = walk(group(l!), group(ticks[2]!), spent);
      const no = walk(group(r!), group(ticks[3]!), spent);
      return `if ${compile(b!, names)} { ${yes} } else { ${no} }`;
    }
    check(k === "some" && ticks.length === 1 && /^\d+$/.test(String(ticks[0])), "needs a loop rule");
    const price = spent + Number(ticks[0]);
    check(Number.isSafeInteger(price) && price > 0, "invalid cost");
    const value = group(b!);
    if (reader) {
      const kind = atom(value[0]!);
      if (kind !== "returned") {
        check(["scalar_a", "bounds_a"].includes(kind) && (!error || error === kind), "unsupported exception");
        error = kind;
      }
      return `((${kind !== "returned"}, ${compile(value[1]!, names)}), ${price}u64)`;
    }
    const ty = value[0] === "i" ? "Int64" : value[0] === "bits" ? show(value[1]!) : "";
    check(ty && (!tag || tag === ty), "expected a single result tag");
    tag = ty;
    return `(${compile(value.at(-1)!, names)}, ${price}u64)`;
  }
  const body = walk(terms(part(source, /^plain f .+? = (.+)$/m)), terms(part(source, /^moves f .+? = (.+)$/m)), 0);
  return { body, tag, error };
}

function generate(dir: string, image: string, proof: string, types: string[], id: number, event: number) {
  const source = read(dir + "/src/" + proof + ".antt");
  const names = part(source, /^plain f (.+?) =/m).split(" ").map(atom);
  const reader = types.includes(vector);
  const scalar = types.filter(t => t !== vector);
  check(types.length === names.length && (!reader || names[0] === "xs0"), "expected scalar words and at most one vector");
  check(source.includes("from unknown." + image + " use image") &&
    part(source, /^pub selected : .+ ≡ some (\d+)$/m) === String(event), "proof does not select this event");
  // In the equation the list comes first. In the call its reference
  // occupies the original argument position.
  const words = names.slice(reader ? 1 : 0);
  const args = names.join(" "), bool = (i: number) => scalar[i] === "Bool";
  const params = words.map((v,i) => `(${v} : ${bool(i) ? "Bool" : "ℕ"})`).join(" ");
  let next = 0;
  const vals = types.map(t => t === vector ? "vector_at a.front.p" : known.get(t) + " " + words[next++]).join(", ");
  const start = `calls_in image w g (fn ${id}) [ ${vals} ]`;
  const inputs = scalar.includes("Bool") ? params : words.length ? `(${words.join(" ")} : ℕ)` : "";
  const env = ["(w : Rest) (g : Frame)", reader && "(a : Vec)", inputs,
    reader && "(xs0 : List ℕ) (initial_a : Has a xs0 w.heap)", reader ? "(z : Answer)" : "(z : Val)"];
  check(source.includes("pub measured : (f : ℕ) " + env.filter(Boolean).join(" ")), "expected scalar or read-only input");
  check(source.includes(`(moved (moves f ${args}) (${start}))`), "call or image mismatch");
  const { body, tag, error } = expression(source, names, reader);
  if (reader) check(source.includes("returned : ℕ → Answer"), "expected a word result");
  const value = tag === "Int64" ? "i" : "bits " + tag;
  const result = reader
    ? `(cond out.0.0 (C.${error || "returned"} out.0.1) (C.returned out.0.1))`
    : `(${value} out.0)`;
  const signature = [reader && "(xs0 : List ℕ)", params, reader ? "(out : (Bool × ℕ) × ℕ)" : "(out : ℕ × ℕ)"].filter(Boolean).join(" ");
  const post = (cost: string) => reader
    ? `C.Post w g a ${result} (moved ${cost} (${start}))`
    : `moved ${cost} (${start}) ≡ got_back_in image w g ${result}`;
  const heap = reader ? " (a : Vec) → Has a xs0 w.heap →" : "";
  const actual = ["w g", reader && "a", ...words, reader && "xs0 has"].filter(Boolean).join(" ");
  const model = reader ? args.replace("xs0", "xs0.now") : args;
  const out = dir + "/binary";
  mkdirSync(out);
  for (const sub of ["proofs", "specs", "src", "unknown"]) mkdirSync(out + "/" + sub);
  const modules = new Set<string>();
  function include(m: string) {
    if (modules.has(m)) return;
    modules.add(m);
    const code = read(dir + "/src/" + m + ".antt");
    write(out + "/unknown/" + m + ".antt", code);
    for (const match of code.matchAll(/^(?:from|use) unknown\.(\w+)/gm)) include(match[1]!);
  }
  include(proof);
  write(out + "/unknown/Lib.antt", [...modules].map(m => "pub mod " + m + "\n").join(""));
  write(out + "/specs/Lib.antt", `from Prim.Native.Nat use ℕ
from std.Bool use Bool
from std.List use [], ◌∷◌
from std.Option use some
from std.Path use ◌≡◌, subst
from julia.Known use Char, UInt64
from julia.Rows use bool
from julia.State use Frame, bits, named, empty
from unknown.Common use i, fn, moved
from unknown.${image} use image
from unknown.Local use Rest, calls_in, got_back_in
use unknown.${proof} as C

${reader ? vectorLogic : ""}
abbrev pub Matches : ${signature} → Type 0
Matches ${args} out = (C.plain 0 ${args} ≡ some ${result}) × (C.moves 0 ${args} ≡ out.1)

abbrev pub Jump : ${signature} → Type 0
Jump ${args} out = (w : Rest) (g : Frame) →${heap} ${post("out.1")}

pub jump : ${signature} → Matches ${args} out → Jump ${args} out
jump ${args} out h w g${reader ? " a has" : ""} =
  subst (λ k. ${post("k")}) h.1 (C.measured 0 ${actual} ${result} h.0)
`);
  write(out + "/proofs/Lib.antt", `from RattleGenerated.Prelude use ThisTarget
mod proofs ⦃this_target : ThisTarget⦄ where

${reader ? "from Rattle.core.specs.Lemmas.Auto use auto" : "pub from Rattle.core.specs.Lemmas.Auto use auto as default_tactic"}
from Rattle.instant.crate.needs use run-returns-goal
from Rattle.instant.specs use jump

${reader ? vectorProofs : ""}
pub run-returns {𝓁} : run-returns-goal {𝓁}
run-returns t = jump ${model.split(" ").map(v => "t.args." + v).join(" ")} _ t.prove
`);
  write(out + "/src/main.rt", `#![targets("x86_64-linux")]
${body.includes("left(") || body.includes("right(") ? `
ghost { from native.Bool use leb };
ghost { from std.Bool use cond };
` : ""}${body.includes("left(") ? `
#[total]
fn left(x: u64, k: u64) -> u64
    ensures { result ≡ cond (leb 64 k) 0 (x * 2 ^ k % 2 ^ 64) }
{
    if k >= 64 { 0 } else { x << k }
}
` : ""}${body.includes("right(") ? `
#[total]
fn right(x: u64, k: u64) -> u64
    ensures { result ≡ cond (leb 64 k) 0 (x / 2 ^ k) }
{
    if k >= 64 { 0 } else { x >> k }
}
` : ""}

${reader ? vectorCode : ""}
#[total]
pub fn run(${[reader && "xs0: &[u64]", ...words.map((v,i) => v + (bool(i) ? ": bool" : ": u64"))].filter(Boolean).join(", ")}) -> (${reader ? "(bool, u64)" : "u64"}, u64)
    ensures { specs.Jump ${model} result }
{
    let out = ${body};
    prove! { specs.Matches ${model} out };
    out
}

#[never_panics]
fn decimal(bytes: &[u8]) -> Option<u64> {
    if bytes.is_empty() { return None; }
    let mut n = 0u64;
    for b in bytes {
        if *b < b'0' || *b > b'9' { return None; }
        n = n.checked_mul(10)?.checked_add((*b - b'0') as u64)?;
    }
    Some(n)
}

#[unconfined]
fn main() {
    let mut args = std::env::args();
    args.next_bytes();
${words.map((v,i) => `    let Some(${v}) = args.next_bytes().and_then(decimal) else { return; };${bool(i) ? "\n    if " + v + " > 1 { return; }" : ""}`).join("\n")}
${reader ? vectorArgs : ""}
    let (answer, moves) = run(${[reader && "&xs0", ...words.map((v,i) => v + (bool(i) ? " == 1" : ""))].filter(Boolean).join(", ")});
    ${reader ? 'println!("{} {} {}", answer.1, moves, if answer.0 { 1u64 } else { 0u64 });' : 'println!("{} {}", answer, moves);'}
}
`);
}

// The definition and the Rattle library use two list vocabularies.
// Relate them once for any read, including an out-of-bounds one.
const vectorLogic = `from Prim.Native.Nat use zero, suc
from native.List use length, get_elem?
from std.Bool use cond
from std.Path use ap, refl
from std.List use List
from std.Option use none
from julia.Lists use len, nth
from unknown.Arrays use Vec, Has, get_word
from unknown.Vector use vector_at

pub size_eq : (xs : List ℕ) → length xs ≡ len xs
size_eq [] = refl
size_eq (x ∷ xs) = ap suc (size_eq xs)

pub nth_eq : (xs : List ℕ) (k : ℕ) → nth xs k ≡ get_elem? xs k
nth_eq [] k = refl
nth_eq (x ∷ xs) zero = refl
nth_eq (x ∷ xs) (suc k) = nth_eq xs k

abbrev pub pick : List ℕ → ℕ → ℕ
pick xs k = elim (get_elem? xs k) [ none ↦ 0 | some x ↦ x ]

pub pick_eq : (xs : List ℕ) (k : ℕ) → pick xs k ≡ get_word xs k
pick_eq xs k = rw (nth_eq xs k) refl
`;

const vectorCode = `ghost { from julia.Lists use len };
ghost { from unknown.Arrays use get_word };

#[total]
fn size(xs: &[u64]) -> u64
    ensures { result ≡ len xs.now }
{
    xs.len() as u64
}

#[total]
fn word(xs: &[u64], k: u64) -> u64
    ensures { result ≡ get_word xs.now k }
{
    let w = if k < xs.len() as u64 { xs[k as usize] } else { 0 };
    prove! { w ≡ specs.pick xs.now k };
    w
}
`;

const vectorProofs = `from Rattle.instant.crate.needs use size-returns-goal, word-returns-goal
from Rattle.instant.specs use size_eq, pick_eq
from std.Path use ◌∙◌
from native.List use get_elem?-eq-none

pub ruleset default_tactic = (auto, get_elem?-eq-none)

pub size-returns {𝓁} : size-returns-goal {𝓁}
size-returns t = t.len.ensures.value ∙ size_eq t.args.xs.now

pub word-returns {𝓁} : word-returns-goal {𝓁}
word-returns t = t.prove ∙ pick_eq t.args.xs.now t.args.k
`;

const vectorArgs = `    let mut xs0 = Vec::new();
    while let Some(bytes) = args.next_bytes() {
        let Some(v) = decimal(bytes) else { return; };
        xs0.push(v);
    }`;
