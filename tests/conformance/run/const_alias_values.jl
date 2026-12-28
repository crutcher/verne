# A parametric alias, `const A{T} = v` (#2474): rc2 lowers it to `const A = (v where T)`, and applying
# the `UnionAll` value gives each binder its argument in turn, as `jl_instantiate_unionall` does.
const Twice{T} = Tuple{T, T}
println(Twice)
println(Twice{Int})
const Bounded{T<:Integer, S} = Tuple{T, Vector{S}}
println(Bounded)
println(Bounded{Int})
println(Bounded{Int, String})
println(Bounded{Int}{Float64})
const Maybe{T} = Union{T, Nothing}
println(Maybe{Int})
println(Maybe{Int} === Union{Nothing, Int})
println((Tuple{T, S} where {T, S}){Int8}{Int16})
println(Twice{Int} <: Twice)
println(Twice{Int} === Tuple{Int, Int})
global const G{T} = Ref{T}
println(G{Int})
f() = Twice{Bool}
println(f())
