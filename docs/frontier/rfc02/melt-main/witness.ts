// Prove that taking the row really works, even though the listener
// theorem by itself would allow a matcher which always misses.
export function takes(sum:boolean,vector:boolean) {
    const equations=[
        "(sameYes k).1",
        "(emptyYes s.m.process.trace h.clean).1",
        "(resolvesYes builtins-COUNT 43 (ev.read_global [ 43 ] s.m.process) h.op43).1"
    ]
    if(sum)equations.push(
        "(resolvesYes (builtins-COUNT + 16) 60 (ev.read_global [ 60 ] s.m.process) h.op60).1",
        "(resolvesYes (suc builtins-COUNT) 45 (ev.read_global [ 45 ] s.m.process) h.op45).1")
    if(vector)equations.push(
        "(sizeYes (ar.parts s.m.process.heap a.addr) a.mem h.parts).1",
        "(wordsYes (ar.slots s.m.process.heap a.mem) a.x a.y a.z a.tail h.memory).1")
    equations.push("(foundYes (attempt a f g n) (suc j, u) e).1")
    return `  pub takes : (s : ev.State) (a : Args) → Fits k s a →
      (f g n j : ℕ) (u : ev.State) → attempt a f g n ≡ some (suc j, u) →
      shortcut g n (place k s a (initial a f)) ≡ some (suc j, place k s a u)
  takes s a h f g n j u e =
    rw (${equations.join(",\n        ")}) refl
`
}

// Use actual words and fuel, but leave every other register open.
// A positive sample has an unconditional graph computation, and
// a conditional hit for every live context with those entry facts.
export function witness(id:number,values:number,s:{inputs:bigint[],moves:number,fuel:bigint,result:bigint}) {
    const {moves:n,inputs,fuel:f,result}=s
    if(n<1)throw Error("No progress")
    const suffix="·"+id
    const call=`attempt b ${f} ${n} ${n}`
    return `
abbrev pub args${suffix} : Args → Args
args${suffix} a = record a { ${inputs.map((w,i)=>"xyz"[i]+" = "+w).join("; ")} }

abbrev pub pause${suffix} : Args → ev.State
pause${suffix} a =
  let b = args${suffix} a in
  elim (${call}) [ none ↦ initial b ${f} | some u ↦ u.1 ]

pub progress${suffix} : (a : Args) →
    let b = args${suffix} a in let t = pause${suffix} a in
    (${call} ≡ some (${n}, t)) ×
    (t.pc ≡ ${values}) × (t.fuel ≡ ${f-BigInt(n)}) ×
    (lookup t.m.frame.values ${values-2} ≡ some (some (int ${result})))
progress${suffix} a = (refl, refl, refl, refl)

pub live${suffix} : (lim : ℕ) (top : CodeInfo) (bs : List CodeInfo) (k : ℕ) (ci : CodeInfo)
    (body : Selected top (some bs) k ci method) (accepted : Checked step quiet program)
    (s : ev.State) (a : Args) → Fits k s (args${suffix} a) →
    let b = args${suffix} a in
    shortcut lim top bs k ci body accepted ${n} ${n} (place k s b (initial b ${f})) ≡
      some (${n}, place k s b (pause${suffix} a))
live${suffix} lim top bs k ci body accepted s a h =
  takes lim top bs k ci body accepted s (args${suffix} a) h
    ${f} ${n} ${n} ${n-1} (pause${suffix} a) (progress${suffix} a).0
`
}
