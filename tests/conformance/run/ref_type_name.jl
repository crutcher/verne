# Core's `Ref` as a value (#2058, layer 3a): an abstract type name, `MemoryRef`'s supertype, with
# rc1's printing, `===`, `<:` and dispatch on `Type{Ref{Int}}`. `Ref(x)` needs `RefValue`: not yet.
println(Ref, " ", typeof(Ref), " ", Core.Ref)
println(Ref{Int}, " ", Ref{Vector{Int}}, " ", typeof(Ref{Int}))
println(Ref{Int} === Ref{Int}, " ", Ref{Int} === Ref{Int8})
println(Ref{Int} <: Ref{Int}, " ", Ref{Int} <: Ref{Integer}, " ", Ref{Int} <: Ref, " ", Vector{Int} <: Ref{Int})
r(::Type{Ref{Int}}) = 1
r(x) = 2
println(r(Ref{Int}), " ", r(Ref{Int8}))
println(Union{Ref{Int}, Nothing})
