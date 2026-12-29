# `P{Int}(1)` calls an instance of a parametric struct: rc1 runs the inner default constructor
# `(::Type{P{T}})(x) where T`, which lowering doesn't make yet, and whose dispatch needs a type value
# matched against `Type{P{T}}` (#1703, #1503): refused, R1592.
# Lifted by: #1703
struct P{T}
    x::T
end
println(1)
p = P{Int}(1)
println(p)
