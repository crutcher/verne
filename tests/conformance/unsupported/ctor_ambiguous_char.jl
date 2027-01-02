# Lifted by: #1066
# `char.jl`'s `(::Type{T})(x::AbstractChar) where T<:Union{Number, AbstractChar}` is ambiguous with the struct's own.
struct P{T} <: Real
    x::T
end
try
    println(P('a'))
catch e
    println(e isa MethodError)
end
