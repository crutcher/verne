// Inputs describe a call. No method number, instruction or cost is supplied.
import { items, lit, nice, parse, shape, show, type T } from "../unknown-inputs/terms";
import { read, stage, write } from "./stage";
import { bodies } from "../emit/tools/image";

type Project = ReturnType<typeof stage>;
function discover(p: Project, name: string, types: string) {
  const tag = p.image.split("\n").find(s => s.startsWith("typeof⟨" + name + "⟩ = named "))?.split(" ")[3];
  if (!tag || !/^\d+$/.test(tag)) throw Error("no function singleton for " + name + " in " + p.from);
  if (!/^[ib]+$/.test(types)) throw Error("use i for Int64 and b for Bool");
  const args = [...types].map((t,i) => ({ key: "a" + i, type: t === "i" ? "ℕ" : "Bool", op: t === "i" ? "int" : "bool" }));
  const params = args.map(a => `(${a.key} : ${a.type})`).join(" ");
  const vars = args.map(a => a.key).join(" ");
  const vals = args.map(a => a.op + " " + a.key);
  const call = `calls_in image w g (fn ${tag}) [ ${vals.join(", ")} ]`;
  const imports = `from std.Bool use Bool, cond, false, true
from std.List use [], ◌∷◌
from julia.State use Frame
from julia.Rows use bool, int
from basis.Frames use fn
from unknown.Common use moved
from unknown.Local use Rest, calls_in
from ${p.from} use image`;
  p.put("Ask", `from Prim.Native.Nat use ℕ
${imports}
from trial.Observe use View, observe

abbrev question : (w : Rest) (g : Frame) ${params} → View
question w g ${vars} = observe 12 0 1 (moved 1 (${call}))
`);
  const raw = p.antt("nf", "--whole", "src/Ask.antt", "question").replace(/^λ [^.]*\. /, "");
  write(p.dir + "/normal", raw + "\n");
  if (process.env.TRACE) console.error(p.dir, raw.slice(0, 1000));
  if (!/^(\w+\.)*seen /.test(raw)) throw Error("no return: " + raw.slice(0,180));
  const [k, world, method, pc, sl, vs, answer] = parse(raw).args;
  const object = /^some\(start\((\d+)\)\)$/.exec(shape(method!))?.[1];
  const bodies = p.image.split("\n\n").filter(b => b.includes("object = start " + object + ";") && b.includes("body = some"));
  const decl = bodies.length === 1 && /^([^ ]+) = record \{/m.exec(bodies[0]!)?.[1];
  const event = p.image.split("\n").find(s => s.startsWith("  adds " + decl + ",") || s.startsWith("  adds " + decl + " "))?.split("-- ")[1];
  if (!event || !/^\d+$/.test(event) || !object) throw Error("cannot identify method " + shape(method!));
  return { tag, event: +event, decl, object, params, vars, vals, imports, call, args,
    moves: number(k!), world: number(world!), pc: number(pc!),
    slots: items(sl!).map(cell), values: items(vs!).map(cell), result: value(answer!) };
}

function number(t: T) {
  const n = Number(lit(t));
  if (!Number.isSafeInteger(n)) throw Error("expected a small literal, found " + shape(t).slice(0,80));
  return n;
}
// Primitive tags come from definition/src/Known.antt.
const known = new Map([...read("../definition/src/Known.antt").matchAll(/^(\w+) = named (\d+) empty$/gm)]
  .map(m => [Number(m[2]), m[1]!]));
function value(t: T) {
  const [ty, payload] = t.args;
  if (ty?.op === "named" && ty.args[1]?.op === "empty" && payload) {
    const id = number(ty.args[0]!);
    if (t.op === "struct" && payload.op === "empty") return "fn " + id;
    if (t.op === "bits") {
      const x = nice(payload);
      if (known.get(id) === "Int64") return "int " + show(x, true);
      if (known.get(id) === "IntrinsicFunction") return "intr " + show(x, true);
      if (known.get(id) === "Bool" && x.op === "cond" && x.args[1]?.op === "1" && x.args[2]?.op === "0")
        return "bool " + show(x.args[0]!, true);
      return `bits (named ${id} empty) ${show(x, true)}`;
    }
  }
  throw Error("cannot print " + shape(t).slice(0,120));
}
function cell(t: T) {
  if (t.op === "none") return null;
  if (t.op === "some") return value(t.args[0]!);
  throw Error("unknown cell " + shape(t).slice(0,120));
}
export type Facts = ReturnType<typeof discover>;
const cells = (vs: (string | null)[]) => vs.length ?
  "[ " + vs.map(x => x === null ? "none" : `some (${x})`).join(", ") + " ]" : "[]";

// Check the complete state both before and after returning. In particular
// the entry frame must really be the one chosen by dynamic dispatch.
function theorem(f: Facts, pick: string) {
  return `-- Dispatched to ${f.decl}, event ${f.event}.
from Prim.Native.Nat use ℕ, suc, bit_and, bit_or, bit_xor, ◌≤◌, ◌*◌, ◌+◌, ◌-◌, ◌/◌, ◌%◌, ◌^◌
from native.Bool use eqb, leb, ltb
${f.imports}
from std.Option use none, some
from std.Path use refl, ◌≡◌
from julia.State use start, statement, bits, named, empty
from julia.Bits use lifted
from basis.Frames use intr
from unknown.Local use frame_of, task_at_in, got_back_in
from unknown.Common use add, sub, less, at_most
${pick}

pub measured : (w : Rest) (g : Frame) ${f.params} →
  let s = ${f.call} in
  let first = frame_of (moved 1 s) in
  let last = record first { pc = ${f.pc}; slots = ${cells(f.slots)}; vals = ${cells(f.values)} } in
  (first.method ≡ some (start ${f.object})) × (first.world ≡ ${f.world}) ×
  (moved ${1+f.moves} s ≡ task_at_in image w (last ∷ g ∷ w.below) statement) ×
  (moved ${2+f.moves} s ≡ got_back_in image w g (${f.result}))
measured w g ${f.vars} = (refl, refl, refl, refl)
`;
}

// This independent instantiation includes an empty caller stack.
function installed(f: Facts, method: string) {
  const start = `(frame ${method} 1 ${cells(["fn " + f.tag, ...f.vals])} ${cells(f.values.map(() => null))})`;
  const end = `(frame ${method} ${f.pc} ${cells(f.slots)} ${cells(f.values)})`;
  return `from basis.Dispatch use ${method}
from basis.Frames use frame
from trial.Rule use Return
from trial.Table use Pick
from std.Logic use inl

back : ${f.params} → Return ${end} (${f.result})
back ${f.vars} [] h = refl
back ${f.vars} (g ∷ fs) h = refl

pub ready : ${f.params} (b : ℕ) → ${1+f.moves} ≤ b →
  Pick ${f.world} ${start} b
    ${end} (${f.moves}, some (${f.result}))
ready ${f.vars} b enough = (((omega, λ fs h. refl), (omega, back ${f.vars})), inl refl)
`;
}

export function derive(p: Project, name: string, types: string) {
  const f = discover(p, name, types);
  const m = p.from === "basis.ProgramsImage" ? bodies.find(m => m.event === f.event) : undefined;
  const proof = theorem(f, m?.method && m.tag && m.slots === f.vals.length + 1 ? installed(f, m.method) : "");
  p.put("Facts", proof);
  return { f, proof };
}

export function verify(p: Project, target?: string) {
  if (target) {
    p.put("Targets", read("Targets.antt"));
    p.put("Accept", `from trial.Facts use ready
from trial.Targets use ${target}

pub accepted : ${target}
accepted = ready
`);
  }
  p.antt("check", "src");
}
