# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0064 is one program asking for pairs.
# which on the original calls selected iterators.jl:286.

# base/essentials.jl:505-512
@eval struct Pairs{K, V, I, A} <: AbstractDict{K, V}
    data::A
    itr::I
    Pairs{K, V, I, A}(data, itr) where {K, V, I, A} = $(Expr(:new, :(Pairs{K, V, I, A}), :(data isa A ? data : convert(A, data)), :(itr isa I ? itr : convert(I, itr))))
    Pairs{K, V}(data::A, itr::I) where {K, V, I, A} = $(Expr(:new, :(Pairs{K, V, I, A}), :data, :itr))
    Pairs{K}(data::A, itr::I) where {K, I, A} = $(Expr(:new, :(Pairs{K, eltype(A), I, A}), :data, :itr))
    Pairs(data::A, itr::I) where {I, A} = $(Expr(:new, :(Pairs{I !== Nothing ? eltype(I) : keytype(A), eltype(A), I, A}), :data, :itr))
end

# base/iterators.jl:286
pairs(nt::NamedTuple) = Pairs{Symbol}(nt, nothing)

# Calls
println(getfield(pairs((a=1,)), :data))
println(getfield(pairs((b=true,)), :data))
println(getfield(pairs((a=1,b=2)), :data))
println(getfield(pairs((a=0,b=0,c=1)), :data))
println(getfield(pairs((a=-1,)), :data))
