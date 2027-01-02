# Lifted by: #1066
# Base's `(::Type{T})(x::T) where T<:Number` is as specific here as the struct's own constructor: Julia throws an ambiguity
# `MethodError`, and the struct's own answer would be wrong.
struct S <: Number
    x
end
try
    println(S(S(1)))
catch e
    println(e isa MethodError)
end
