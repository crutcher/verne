// Read the reduced frames as a table of restart maps. Name every
// distinct addition once. Reject other residual arithmetic.
import { items, tuple } from "./quote"
import { list } from "./lower"
import { write } from "./stage"

export function schedule(dir:string, form:string) {
    const parts = form.split(". ",2)
    if (parts[0]!=="λ c x y z") throw Error("Different loop inputs")
    const rows = items(parts[1]).map(s=>tuple(s,3))
    if (rows.length!==59 || rows.at(-1)![0]!=="23") throw Error("Missing trip or exit")
    const sums = new Map<string,string>()
    const ops:string[] = []
    function cell(text:string) {
        let s = text.replaceAll("Rattle.base.specs.","").replaceAll("std.Bool.","")
        // Only a previous sum or zero plus one of the three inputs.
        for (;;) {
            const m = /\(Prim\.Native\.Nat\.◌%◌ \(Prim\.Native\.Nat\.◌\+◌ (0|a\d+) ([xyz])\) 18446744073709551616\)/.exec(s)
            if (!m) break
            if (!sums.has(m[0])) {
                const name = "a"+ops.length
                ops.push("let "+name+" = add "+m[1]+" "+m[2]+" in")
                sums.set(m[0],name)
            }
            s = s.replaceAll(m[0],sums.get(m[0])!)
        }
        if (!/^(?:none|some (?:nothing|\((?:int|tuple|function|bool) .+\)))$/.test(s) ||
            s.includes("Prim.") || s.includes("elim")) throw Error("Cannot quote "+s)
        return s
    }
    const fuel = (n:number) => "(suc ".repeat(n)+"extra"+")".repeat(n)
    const frame = rows.slice(1).map(([pc,sl,vs],i)=>{
        const slots=items(sl), values=items(vs)
        if (slots.length!==5 || values.length!==23 || !/^\d+$/.test(pc)) throw Error("Unknown shape")
        return `frame c ${pc} ${fuel(rows.length-1-i)}\n      ${list(slots.map(cell))}\n      ${list(values.map(cell))}`
    })
    if (ops.length!==3) throw Error("Unexpected number of arithmetic operations")
    const source = `-- Generated from the normal forms of the one-turn machine.
from Prim.Native.Nat use ℕ, suc, ◌-◌
from std.List use List, [], ◌∷◌
from std.Bool use true, false
from std.Option use some, none
from std.Path use ◌≡◌, refl
from Rattle.base.specs use int, function, bool, vcons, vnil, tuple, nothing, ok
from Rattle.eval.specs.Foreign use Answer
use Rattle.eval.specs.EvalIr as e
from sample.Bodies use loop
from sample.Slice use Context
from sample.Linear use add, Track, pick, pause
from sample.Tuple use start, frame

mod _ (c : Context) (x y z extra : ℕ) where
  abbrev pub entry : e.State
  entry = start c x y z ${fuel(rows.length)}

  abbrev pub maps : ℕ → ℕ → ℕ → List e.State
  maps a0 a1 a2 =
    [ ${frame.join(",\n    ")} ]

  abbrev pub path : List e.State
  path =
    ${ops.join("\n    ")}
    maps a0 a1 a2

  pub checked : Track c.limit c.top (some [ loop ]) entry path
  unfolding native.List.replicate Rattle.eval.specs.BaseNames.is_base_export
    Rattle.eval.specs.Ops.op_of Rattle.eval.specs.Builtins.call Rattle.eval.specs.Builtins.printed_raw
    Rattle.eval.specs.NamedTuples.call_full Rattle.eval.specs.NamedTuples.printed
  checked = ${frame.map(()=>"(refl, refl, refl, refl,").join("\n    ")} tt${")".repeat(frame.length)}

  pub sameListener : (n : ℕ) (S : Type 0) (fa : Answer S) (s : S) →
      let z = pick n entry path in
      e.s_listen_with fa n c.limit c.top (some [ loop ]) entry s ≡
      e.s_listen_with fa (n - z.0) c.limit c.top (some [ loop ]) z.1 s
  sameListener n = pause c.limit c.top (some [ loop ]) n entry path checked

  pub last : let q = pick 58 entry path in
      (q.0 ≡ 58) × (e.move c.limit c.top (some [ loop ]) q.1 ≡
        e.stopped (e.finished (ok (int (add (add (add 0 x) y) z)))) q.1.m)
  last = (refl, refl)
`
    write(dir+"/src/Loop.antt",source)
    console.log(frame.length,"restart maps after entry,",ops.length,"Core additions")
}
