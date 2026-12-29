# `@atomic a.x += v` (#3307): rc2's `modifyproperty!`, which Verne doesn't have yet.
# Lifted by: #3307
mutable struct S
    x::Int
end
s = S(1)
println("before")
println(@atomic :not_atomic s.x += 1)
