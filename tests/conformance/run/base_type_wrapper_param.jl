# A builtin type name's wrapper as a parameter (#2981): the wrapper rule keeps `AbstractRange` itself as
# `Tuple`'s parameter, puts the type name's own wrapper in place of a spelling with other variable names
# (`===`), and keeps a spelling with a binder narrower than its parameter (`AbstractUnitRange{T} where
# T<:Integer`), which isn't `==` the wrapper. Methods on them define; calling one is
# unsupported/base_type_wrapper_method.jl.
println(Tuple{AbstractRange})
println(Tuple{AbstractArray, Int})
println(Tuple{AbstractUnitRange, AbstractVector})
println(Tuple{OrdinalRange})
T = TypeVar(:T, Integer)
println(Tuple{UnionAll(T, AbstractUnitRange{T})})
S = TypeVar(:S)
println(Tuple{UnionAll(S, AbstractRange{S})})
println(Tuple{UnionAll(S, AbstractRange{S})} === Tuple{AbstractRange})
println(Tuple{AbstractRange} === Tuple{AbstractRange})
f(x::AbstractRange) = 1
g(s, r::AbstractUnitRange{<:Integer}) = 2
h(t::Tuple{AbstractArray}) = 3
println("defined")
