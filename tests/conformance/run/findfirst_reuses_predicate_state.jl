# Each `findfirst` of a tuple starts at the first element, with the predicate's state as the search before
# left it (`base/tuple.jl:527`).
mutable struct OneMatch <: Function
    used::Bool
    calls::Int
end
function (p::OneMatch)(x)
    p.calls += 1
    if x && !p.used
        p.used = true
        return true
    end
    false
end

p = OneMatch(false, 0)
items = (false, true)
println(findfirst(p, items), " after ", p.calls)
println(findfirst(p, items), " after ", p.calls)
