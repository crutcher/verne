# `f(P, Q)` with two open types among its arguments: dispatch reads one open type's element by hand, not
# two yet (#1236): refused, R1587.
# Lifted by: #1236
struct P{T}
    x::T
end
struct Q{T}
    y::T
end
f(::Type{P}, ::Type{Q}) = 7
println(1)
println(f(P, Q))
