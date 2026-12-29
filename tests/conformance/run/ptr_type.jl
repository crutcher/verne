# Core's `Ptr{T}` as a type (#3380, layer 1): `primitive type Ptr{T} <: Ref{T} 64 end` (rc2's
# base/boot.jl), its name, its instances and how they print, their place under `Ref{T}`, and
# `Ptr{Cvoid}` as `Ptr{Nothing}`. A `Ptr` value is the next layer's.
println(Ptr, " ", typeof(Ptr), " ", typeof(Ptr{Int}))
println(Ptr{Int}, " ", Ptr{Cvoid}, " ", Ptr{Ptr{UInt8}}, " ", Ptr{Ref{Int}}, " ", Ref{Ptr{Int}})
println(Ptr{Int} <: Ref{Int}, " ", Ptr{Int} <: Ref, " ", Ptr{Int} <: Ptr, " ", Ptr{Int} <: Ref{Int32})
println(Ptr{Int8} === Ptr{Int8}, " ", Ptr{Int} == Ptr{Int64}, " ", Core.Ptr === Ptr, " ", Base.Ptr === Ptr)
println(Union{Ptr{Int}, Int}, " ", Union{Ptr{Int}, Ptr{UInt8}, Nothing}, " ", Tuple{Ptr{Cvoid}, Int})
println(Ptr{T} where T<:Integer, " ", Type{Ptr{Int}})
h(::Type{Ptr{Int}}) = 5
h(::Any) = 6
println(h(Ptr{Int}), " ", h(Ptr{Int8}), " ", h(Int))
