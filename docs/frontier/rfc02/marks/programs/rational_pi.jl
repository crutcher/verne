# `Rational{T}(π)` runs the methods of the program's own `T`. Right is 2.
struct Small <: Integer
    n::Int8
end
const seen = Ref(0)
function Base.rationalize(::Type{Small}, x::BigFloat; tol=0)
    seen[] += 1
    Rational{Small}(rationalize(Int8, x; tol))
end
Base.BigFloat(r::Rational{Small}) = BigFloat(numerator(r).n // denominator(r).n)
convert_pi() = Rational{Small}(π)
convert_pi()
convert_pi()
println(seen[])
