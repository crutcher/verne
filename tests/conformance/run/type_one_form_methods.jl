# Dispatch, `isa` and `<:` where a type is written `Type` or `Type{T} where T` (#1006).
println(Int isa Type, " ", Int isa (Type{T} where T), " ", Type isa (Type{T} where T), " ", 1 isa (Type{T} where T), " ", Union{} isa (Type{T} where T))
println(Type isa UnionAll, " ", Type isa DataType, " ", typeof(Type) === UnionAll, " ", (Type{T} where T) isa Type{Type})
println(DataType <: Type, " ", UnionAll <: (Type{T} where T), " ", Union <: Type, " ", Type <: Any, " ", Type{Int} <: Type, " ", Type <: DataType)
struct P{T} end
g(::P{Type}) = 1
g(::P{DataType}) = 2
println(g(P{Type{T} where T}()), " ", g(P{Type}()), " ", g(P{DataType}()))
h(::Type{Type}) = "Type"
h(::Type{DataType}) = "DataType"
h(::Type) = "other"
println(h(Type), " ", h(Type{T} where T), " ", h(DataType), " ", h(Int), " ", h(Union{}))
k(::UnionAll) = "UnionAll"
k(::DataType) = "DataType"
k(::Any) = "Any"
println(k(Type), " ", k(Type{T} where T), " ", k(Type{Int}), " ", k(1))
# One signature: the second definition takes the first one's place.
const TT = Type{T} where T
m(::Type) = 1
m(::TT) = 2
println(m(Int), " ", m(Type))
n(x::Union{Function, TT}) = 1
n(x::Union{Type, Function}) = 2
println(n(sin), " ", n(Int))
w(t::Tuple{TT, Int}) = "pair"
w(t) = "no"
println(w((Int, 1)), " ", w((1, 1)), " ", w((Type, 1)))
v(xs::Type...) = length(xs)
println(v(Int, Type, TT, Union{Int, Bool}))
struct Box
    t::Type
    u::TT
end
println(fieldtype(Box, 1) === fieldtype(Box, 2), " ", Box(Int, Type))
try
    sizeof(Type)
catch e
    println(typeof(e), ": ", e.msg)
end
