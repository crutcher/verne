# Ask Julia for the sums and products that have a theorem, on three vectors of each length from 0 to 15, and write each answer as an
# equation with that of the theorem.
include("../folds/common.jl")
include("../trials.jl")
function ask()
    total = 0
    open("src/ShortTrials.antt","w") do io
        println(io,TOLD)
        rows = [split(l,'\t') for l in eachline("gates")]
        filter!(r->r[4] != "-",rows)
        foreach(r->println(io,"use openbase.Short",r[1]," as Short",r[1]),rows)
        for r in rows, n in 0:15, (j,xs) in enumerate(([1,2,3],[-1,-37,5],[typemax(Int),2,typemin(Int)]))
            a = Int64[xs[mod1(i,3)] for i in 1:n]
            before = Tuple(args(parse(Int,r[5]),a)[1:end-1])
            right = row(getglobal(Base,Symbol(r[2])),copy(a),(),before)
            println(io,"\npub short$(r[1])_$(n)_$j : after (Short$(r[1]).answer $n (given $(list(a)))) ≡ $right\nshort$(r[1])_$(n)_$j = refl")
            total += 1
        end
    end
    println(total," calls in Julia, at lengths 0 to 15")
end
ask()
