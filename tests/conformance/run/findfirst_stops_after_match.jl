# `findfirst` of a tuple asks in order and stops at the first match: the last two elements are never asked
# (`base/tuple.jl:527`).
struct StopHere end

function matches(x::Int)
    println(x)
    x == 4
end
matches(::StopHere) = error("predicate ran past the match")

println(findfirst(matches, (2, 4, StopHere(), 4)))
