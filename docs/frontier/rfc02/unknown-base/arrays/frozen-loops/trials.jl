# Ask Julia for each call of a table that has a proof, on 20 vectors, and write each answer as an equation with that of the proof.
#     julia trials.jl DRAW
include("../folds/common.jl")
include("../trials.jl")
function ask(path)
    vectors = [reduce(vcat,[WORDS[n] for n in SIZES]); [[1],[0,0],[3,0],[0,-4],[-4,0,2],[typemax(Int),1,typemin(Int)],fill(0,3)]]
    for (i,r) in sort!(collect(table(path)),by=first)
        isfile("src/Fold$i.antt") || continue
        f,k = getglobal(Base,Symbol(r[2])),parse(Int,r[3])
        open("src/FoldTrials$i.antt","w") do io
            println(io,TOLD,"\nfrom openbase.Fold$i use predicted")
            for (j,a) in enumerate(vectors)
                xs = args(k,copy(a))
                at = findfirst(x->x isa Vector,xs)
                right = row(f,xs[at],Tuple(xs[at+1:end]),Tuple(xs[1:at-1]))
                println(io,"\npub trial$j : after (predicted $(length(a)) (given $(list(a)))) ≡ $right\ntrial$j = refl")
            end
        end
    end
end
ask(ARGS[1])
