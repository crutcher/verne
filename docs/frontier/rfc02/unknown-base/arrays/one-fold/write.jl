# Fifteen folds from the six laws of Laws.antt: foldl(op, A) and mapfoldl(f, op, A), for f = identity, -, x -> x + k and x -> x * k
# (Base.Fix2, for every k), and op = +, * and -. What is written for each is only how the calls are routed, which AnTT checks by
# running them. The law of a function appears once, in Laws.antt.
const MAPS = ["left","both","negate","inc","scale"]

function fold(io,m,op,empty)
    bound = m in ("inc","scale")
    typ,arg = bound ? ("(k : ℕ) → "," k") : ("","")
    f = m == "left" ? "" : m == "both" ? "B.both1" : m == "negate" ? "B.negate1" : m == "inc" ? "(L.capture B.shift1 k)" : "(L.capture B.scale1 k)"
    law = bound ? "(L.$m k)" : "L.$m"
    law_ok = bound ? "(L.$(m)_ok k)" : "L.$(m)_ok"
    entry = m == "left" ? "entry B.left [ B.$op, arr ]" : "entry B.both [ $f, B.$op, arr ]"
    # The moves until the common method starts.
    t = m == "left" ? 213 : m == "both" ? 142 : 500
    e = "($(m)_$(op)_in$arg)"
    # With + and with *, Julia has an answer for some empty folds, and an ArgumentError for the others.
    nil = isnothing(empty) ? "(refuses $e)" : "(λ a. returns ($e 0 a) (int $empty))"
    direct = m in ("left","both")
    result = direct ? "(λ x. x) L.$op" : "$law (λ u x. L.$op u ($law x))"
    full = "$e $t int $result $nil"
    println(io,"""

    abbrev pub $(m)_$(op)_in : $(typ)Entry
    $(m)_$(op)_in$arg = $entry
    abbrev pub $(m)_$(op)_out : $(typ)ℕ → Data → Answer
    $(m)_$(op)_out$arg = answer $full
    pub $(m)_$op : $(typ)Result $full""")
    if direct
        println(io,"""
        $(m)_$op$arg = correct $full
          (λ n a. refl) (λ a. (400, refl)) (λ n a u. (40, refl)) (λ x s t fr. (11, refl))
          (λ u x. binary B.$op (int u) (int (raw x)) (int (L.$op u (raw x))) (λ s t fr. ((refl, refl), refl)) (L.$(op)_ok u (raw x)))""")
    else
        println(io,"""
        $(m)_$op$arg = public_fold int int $f B.$op $law (λ x. x) L.$op
          $law_ok L.$(op)_ok (λ x s t fr. (11, refl)) (λ u x s t fr. ((refl, refl), refl))
          (λ x s t fr. ((refl, refl), ((refl, refl), refl))) (λ u x s t fr. ((refl, refl), ((refl, refl), refl)))
          $e $t $nil (λ n a. refl) refl refl (λ a. (400, refl)) (λ n a u. (40, refl))""")
    end
end
# What Julia does with an empty vector.
const MAKE = Dict("both"=>identity,"negate"=>-,"inc"=>Base.Fix2(+,3),"scale"=>Base.Fix2(*,3))
nothing_left(m,op) = try m == "left" ? foldl(op,Int64[]) : mapfoldl(MAKE[m],op,Int64[]) catch e e isa ArgumentError ? nothing : rethrow() end
open("src/Instances.antt","w") do io
    print(io,"""
    -- Fifteen folds, written by write.jl.
    from Prim.Native.Nat use ℕ
    from std.List use [], ◌∷◌
    from std.Option use some
    from std.Path use refl
    from julia.Rows use int
    from julia.State use struct, more, empty, uncaught
    use julia.Known as K
    from openbase.Compose use binary, public_fold
    from openbase.Cuts use Answer, returns
    from openbase.Kernel use entry
    from openbase.Vector use arr, Data, raw
    from openbase.Wrapper use Entry, Result, correct, answer
    use openbase.Laws as L
    use openbase.World as B

    abbrev refuses : Entry → Data → Answer
    refuses e a = (some (uncaught (struct K.ArgumentError (more B.message empty))), (e 0 a).heap)
    """)
    for m in MAPS, (op,f) in (("plus",+),("times",*),("minus",-)) fold(io,m,op,nothing_left(m,f)) end
end
