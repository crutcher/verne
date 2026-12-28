# Ask Julia for the four reductions and foldl(-, A), and write each answer as an equation with that of the theorem. The vectors:
# ones, a word that changes at every place, and up to length 31 one with the least and the greatest Int64.
include("../trials.jl")
const STRIDE = 0x9e3779b97f4a7c15
families(n) = [("(λ _. 1)", ones(Int64,n)), ("(λ i. $STRIDE * i)", [reinterpret(Int64,STRIDE*UInt64(i)) for i in 0:n-1]),
    (n <= 31 ? [(xs = Int64[(-37,typemax(Int64),2,typemin(Int64),0)[mod1(i,5)] for i in 1:n]; ("(given $(list(xs)))",xs))] : [])...]
function ask()
    total = 0
    open("src/Trials.antt","w") do io
        println(io,TOLD,"\nfrom Prim.Native.Nat use ◌*◌\nfrom openbase.Told use told\nuse openbase.Reductions as R\n")
        for n in (0,1,2,3,14,15,16,17,31,1023,1024,1025,1026,2048,2049), (words,xs) in families(n)
            calls = Any[("R.some_sum",sum),("R.some_subtract",a->mapreduce(identity,-,a))]
            for k in (n <= 31 ? (-37,0,3,typemin(Int64),typemax(Int64)) : (3,typemin(Int64)))
                f = Base.Fix2(+,k)
                push!(calls,("R.some_sum_shift $(digits_of(k))",a->sum(f,a)),("R.some_max_shift $(digits_of(k))",a->maximum(f,a)))
            end
            for (answer,call) in calls
                total += 1
                a = copy(xs)
                right = seen(try call(a) catch e e isa ArgumentError ? e : rethrow() end,a)
                a == xs || error("changed")
                println(io,"pub trial$total : told ($answer $n $words) ≡ $right\ntrial$total = refl")
            end
        end
    end
    println("$total calls in Julia, at lengths from 0 to 2,049")
    for n in (1024,1025)
        println("On $n ones, mapreduce(identity, -, A) is ",mapreduce(identity,-,ones(Int64,n)),", and foldl(-, A) is ",foldl(-,ones(Int64,n)))
    end
end
ask()
