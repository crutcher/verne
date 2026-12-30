# `P(1)` calls a parametric struct's wrapper: rc1 runs the outer default constructor
# `(::Type{P})(x::T) where T`, which lowering doesn't make yet (#1703): refused, R1593.
# Lifted by: #1703
struct P{T}
    x::T
end
println(1)
p = P(1)
println(p)
