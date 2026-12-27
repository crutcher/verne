// Optional extension after the freeze. For a leading Boolean input,
// run both constructors. Keep even opaque constants in dead cells.
// Emit one equation by cases without requiring equal path lengths.
import { items, parse, show, type T } from "../unknown-inputs/terms";
import { stage } from "./stage";

export function split(name: string, arity: number) {
  const p = stage();
  const tag = p.image.split("\n").find(s => s.startsWith("typeof⟨" + name + "⟩ = named "))?.split(" ")[3];
  if (!tag || !/^\d+$/.test(tag)) throw Error("missing function");
  const args = Array.from({length: arity-1}, (_,i) => "x" + i);
  const vars = args.join(" "), params = "(w : Rest) (g : Frame) (" + vars + " : ℕ)";
  const call = (b: string) => `calls_in image w g (fn ${tag}) [ bool ${b}, ${args.map(x => "int " + x).join(", ")} ]`;
  const header = `from Prim.Native.Nat use ℕ
from std.Bool use Bool, true, false
from std.List use [], ◌∷◌
from std.Option use some, none
from std.Path use refl, ◌≡◌
from julia.State use Frame, statement, def, bits, named, empty, struct, start
from julia.Rows use int, bool
from basis.Frames use fn
from basis.ProgramsImage use image
from unknown.Common use moved
from unknown.Local use Rest, calls_in, frame_of, task_at_in, got_back_in
from trial.Observe use View, observe
`;
  const list = (t: T) => "[ " + items(t).map(x => show(x)).join(", ") + " ]";
  const begin = performance.now();
  const cases = ["false", "true"].map(b => {
    p.put("Ask", header + `
abbrev question : ${params} → View
question w g ${vars} = observe 12 0 1 (moved 1 (${call(b)}))
`);
    const view = parse(p.antt("nf", "--whole", "src/Ask.antt", "question").replace(/^λ [^.]*\. /, ""));
    const [k, world, method, pc, sl, vs, result] = view.args;
    if (view.op !== "seen" || !/^\d+$/.test(k!.op)) throw Error("no return after splitting");
    console.log(name, b, k!.op, show(result!));
    return `Route ${b} w g ${vars} =
  let s = ${call(b)} in
  let first = frame_of (moved 1 s) in
  let last = record first { pc = ${show(pc!)}; slots = ${list(sl!)}; vals = ${list(vs!)} } in
  (first.method ≡ ${show(method!)}) × (first.world ≡ ${show(world!)}) ×
  (moved ${+k!.op+1} s ≡ task_at_in image w (last ∷ g ∷ w.below) statement) ×
  (moved ${+k!.op+2} s ≡ got_back_in image w g (${show(result!)}))`;
  });
  const proof = header + `
abbrev pub Route : Bool → ${params} → Type 0
${cases.join("\n")}

pub measured : (b : Bool) ${params} → Route b w g ${vars}
measured false w g ${vars} = (refl, refl, refl, refl)
measured true w g ${vars} = (refl, refl, refl, refl)
`;
  p.put("Cases", proof);
  const check = performance.now();
  p.antt("check", "src");
  console.log(p.dir, "case split seconds", (check-begin)/1000, (performance.now()-check)/1000);
  return proof;
}
if (import.meta.main) split(process.argv[2]!, Number(process.argv[3]));
