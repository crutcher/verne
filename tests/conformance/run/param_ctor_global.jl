# `global f(…) where {T} = new{T}(…)` inside a struct, as `Rational`'s `unsafe_rational` is written
# (#1704).
struct R{T<:Integer} <: Real
    num::T
    den::T
    global unsafe_r(::Type{T}, n, d) where {T} = new{T}(n, d)
end
println(unsafe_r(Int, 1, 2).den); println(typeof(unsafe_r(Int8, 1, 2)))
