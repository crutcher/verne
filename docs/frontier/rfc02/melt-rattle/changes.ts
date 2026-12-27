// Rejection cases are statements about the existing load functions. A
// successful load cannot expose a different first instruction. Use one
// representative of every opcode, including each distinct shortcut.
import { strict as check } from "node:assert";
import { readFileSync } from "node:fs";
import { arithmetic, collect, crate, instruction, native, page, paths, qualify, type Path } from "./paths";

function label({tag,op}: Path) {
  const suffix = tag === 3 ? arithmetic[op] : op >= 0 ? native[op] : "";
  return "claim_" + instruction[tag].toLowerCase() + (suffix ? "_" + suffix.toLowerCase() : "");
}

function claims() {
  collect();
  const reps = [...new Map(paths.map(p => [label(p),p])).values()];
  check.equal(new Set(reps.map(p => p.tag)).size,8);
  return reps;
}

const specs = `from Prim.Native.Nat use suc
from std.List use [], ◌∷◌
from melted.Tree use known
from melted.Residual use Body, arith, jump, leave, down, scan, unpair, unnum, verify
use machine.Core as C

-- Change only the first instruction. Jump gains an extra tree operand.
abbrev pub changed : Body → Body
changed leave = jump 1 0 [] []
changed (jump k j ns vs) = jump k j ns (known (C.num 0) ∷ vs)
changed (arith i op a b t) = arith (suc i) op a b t
changed (down a i l r) = down (suc a) i l r
changed (scan i op e t) = scan i C.ownName e t
changed (verify op e v t) = verify C.ownName e v t
changed (unpair a l r t) = unpair a (suc l) r t
changed (unnum a i t) = unnum a (suc i) t
changed b = b
`;

// Limit each claim to exactly the opcode under test. In particular a
// counterexample for a store cannot start with a handoff or a load.
function pattern({tag,op}: Path) {
  const fields = ["", "(_, _, _, _)", "(_, _, _, _)", `(_, Op::${arithmetic[op]}, _, _, _)`,
    `(_, Native::${native[op]}, _, _)`, "(_, _, _, _)", "(_, _, _)", `(Native::${native[op]}, _, _, _)`];
  return `let Body::${instruction[tag]}${fields[tag]} = b else { return None; };`;
}

function print(reps: Path[], alternate: boolean) {
  const term = alternate ? "specs.changed b.now" : "b.now";
  const functions = reps.map(p => {
    const t = p.tag ? qualify(p.id,"P") : "()";
    const expected = p.tag ? `result ≡ Some (${term})` : `(${term}) ≡ B.leave`;
    const walk = p.tag ? qualify(p.id,"walk")+"(&k, n, s)" : "None";
    return `pub fn ${label(p)}(b: &Body) -> Option<${t}>
    ensures { result ≡ None ⊎ ${expected} }
{
    ${pattern(p)}
    ${qualify(p.id,"bind")}(b)
}

pub fn run_${label(p)}(b: &Body, n: u64, s: Frame) -> Option<Option<Jump>>
    ensures { result ≡ None ⊎ result ≡ Some (B.walk n (${term}) s) }
{
    ${pattern(p)}
    let k = ${qualify(p.id,"bind")}(b)?;
    Some(${walk})
}
`;
  });
  crate(alternate ? "disputed" : "unchanged",
    "use checker::Body;\nuse frames::{Frame, Jump};\nuse one::Native;\nuse arithmetic::Op;\n" +
    "ghost { use melted.Residual as B };\n\n" + functions.join("\n"),
    [...new Set(reps.map(p=>page(p.id)))], specs);
}

const reps = claims();
const log = process.argv[2];
if (log) {
  const errors = readFileSync(log,"utf8").split("\n").filter(line=>line.startsWith("error:"));
  const names = reps.flatMap(p => [label(p),"run_"+label(p)]);
  check.deepEqual(errors.sort(),names.map(n =>
    "error: `" + n + "` has goals that its tactic doesn't prove").sort());
  console.log(errors.length,"changed-instruction claims refused");
} else {
  check(!reps.some(p => (p.tag === 4 || p.tag === 7) && native[p.op] === "OwnName"));
  print(reps,false);
  print(reps,true);
  console.log(reps.map(label).join(" "));
}
