# An error in the predicate ends `findfirst` of a tuple, and what the predicate wrote before stays
# (`base/tuple.jl:527`).
mutable struct TracePredicate <: Function
    visits::Int
end
function (p::TracePredicate)(x)
    p.visits = 10 * p.visits + x
    x == 4 && throw(:stop)
    false
end
p = TracePredicate(0)
try
    findfirst(p, (2, 4, 8))
catch e
    e === :stop || rethrow()
    println(e, " after ", p.visits)
end
