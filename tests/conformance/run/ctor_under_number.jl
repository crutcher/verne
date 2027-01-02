# A constructor of a struct under `Number` or `AbstractChar` beside the four methods that Base has for every such type
# (`boot.jl`'s `(::Type{T})(x::T) where T<:Number`, `char.jl`'s three): where the struct's own method is surely more
# specific, or Base's doesn't take the argument, it's the struct's (#1066).
struct A{T} <: Real
    x::T
end
struct B{T<:Real} <: Real
    x::T
end
struct D <: Real
    x::Int
end
# A union that holds the struct itself is as specific as the type Base's method takes.
struct U <: AbstractChar
    x::Int
    y::Int
end
U(x::Union{Int,U}) = U(x isa Int ? x : 7, 0)
struct G{T}
    x::T
end
println(A(1))
println(A{Int}(1.0))
println(A{A{Int}}(A(1)))
println(A{Any}(A(1)))
println(B(1))
println(B(B(1)))
println(D(1))
println(G(G(1)))
println(G('a'))
println(U(1) isa U)
println(U(U(1, 2)).x)
