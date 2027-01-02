# Lifted by: #1066
# The same with a parameter: `P(x::T) where T` and Base's `(::Type{T})(x::T) where T<:Number` are ambiguous.
struct P{T} <: Real
    x::T
end
try
    println(P(P(1)))
catch e
    println(e isa MethodError)
end
