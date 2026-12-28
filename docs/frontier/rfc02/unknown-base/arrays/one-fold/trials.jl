# Ask Julia for the fifteen folds, the three reductions with a seed, and any(p, A) and count(p, A) for seven predicates, and write
# each answer, with the caller's vector after the call, as an equation with that of the theorem.
include("../trials.jl")
include("calls.jl")
const LO,HI = typemin(Int64),typemax(Int64)
const VECTORS = [Int64[],[0],[1],[-1],[LO],[HI],[HI,1],[HI,HI],[LO,-1],[LO,LO],[1,2,3],[1,3,2],[0,0,0],[1,0,1],[-37,1,0,HI],[HI,LO,-1,1],
    [0,0,0,0,0],[HI,1,LO,-37,-1],[3],[-37],[7,2,0,1],fill(2,17),collect(-8:7),collect(-8:8)]
const KS = (LO,-37,0,3,HI)
bits(x) = digits_of(x)
function ask()
    calls = Any[]
    for (op,g) in (("plus",+),("times",*),("minus",-))
        push!(calls,("I.left_$(op)_out",a->foldl(g,a)),("I.both_$(op)_out",a->mapfoldl(identity,g,a)),("I.negate_$(op)_out",a->mapfoldl(-,g,a)))
        for k in KS
            push!(calls,("I.inc_$(op)_out $(bits(k))",a->mapfoldl(Base.Fix2(+,k),g,a)),("I.scale_$(op)_out $(bits(k))",a->mapfoldl(Base.Fix2(*,k),g,a)))
        end
    end
    for (k,z) in zip(KS,(LO,5,HI,-1,0))
        f,here = Base.Fix2(+,k),"$(bits(k)) $(bits(z))"
        for (name,t,op,call) in (("reduce",405,"L.minus",a->seed_reduce(f,-,z,a)),("sum",2420,"L.plus",a->seed_sum(f,z,a)),
                                 ("maximum",2420,"Max.higher",a->seed_max(f,z,a)))
            push!(calls,("S.answer (Key.$name $here) $t int int $(bits(z)) (L.inc $(bits(k))) $op",call))
        end
    end
    predicates = Any[(iszero,"B.pred1","(Key.eq 0)"),(short,"B.short","Short.test")]
    append!(predicates,[(==(k),"(L.capture B.counts1 $(bits(k)))","(Key.eq $(bits(k)))") for k in KS])
    for (p,value,test) in predicates
        push!(calls,("S.answer (counting $value) 2453 int bool 0 $test Key.bump",a->count(p,a)),("any_answer $value $test",a->any(p,a)))
    end
    open("src/Trials.antt","w") do io
        println(io,TOLD,"\nfrom openbase.Callback use answer as any_answer\nfrom openbase.Together use counting\nfrom openbase.Told use told")
        for (m,s) in (("Instances","I"),("Keyword","Key"),("Laws","L"),("Maximum","Max"),("Seeded","S"),("Short","Short"),("World","B"))
            println(io,"use openbase.$m as $s")
        end
        for (i,(answer,call)) in enumerate(calls)
            left = ["after ($answer $(length(xs)) (given $(list(xs))))" for xs in VECTORS]
            right = [row(call,copy(xs),(),()) for xs in VECTORS]
            println(io,"\npub trial$i : [ ",join(left,",\n    ")," ] ≡ [\n    ",join(right,",\n    ")," ]\ntrial$i = refl")
        end
        # The fold from the left, where the reduction in blocks (../blocks) gives another answer.
        println(io,"\npub ones : told (I.left_minus_out 1025 (λ _. 1)) ≡ $(seen(foldl(-,ones(Int64,1025)),Int64[]))\nones = refl")
    end
    println(length(calls)*length(VECTORS)+1," calls in Julia, for ",length(calls)," folds and searches")
end
ask()
