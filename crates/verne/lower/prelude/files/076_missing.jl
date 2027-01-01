# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/missing.jl:168-168
xor(a::Missing, b::Bool) = missing

#@ base/missing.jl:169-169
xor(b::Bool, a::Missing) = missing

#@ base/missing.jl:170-170
xor(::Missing, ::Integer) = missing

#@ base/missing.jl:171-171
xor(::Integer, ::Missing) = missing

#@ base/missing.jl:173-173
*(d::Missing, x::Union{AbstractString,AbstractChar}) = missing

#@ base/missing.jl:174-174
*(d::Union{AbstractString,AbstractChar}, x::Missing) = missing

#@ base/missing.jl:176-179
function float(A::AbstractArray{Union{T, Missing}}) where {T}
    U = typeof(float(zero(T)))
    convert(AbstractArray{Union{U, Missing}}, A)
end

#@ base/missing.jl:180-180
float(A::AbstractArray{Missing}) = A

#@ base/missing.jl:231-231
skipmissing(itr) = SkipMissing(itr)

#@ base/missing.jl:233-235
struct SkipMissing{T}
    x::T
end

#@ base/missing.jl:236-236
IteratorSize(::Type{<:SkipMissing}) = SizeUnknown()

#@ base/missing.jl:237-237
IteratorEltype(::Type{SkipMissing{T}}) where {T} = IteratorEltype(T)

#@ base/missing.jl:238-238
eltype(::Type{SkipMissing{T}}) where {T} = nonmissingtype(eltype(T))

#@ base/missing.jl:240-250
function iterate(itr::SkipMissing, state...)
    y = iterate(itr.x, state...)
    y === nothing && return nothing
    item, state = y
    while ismissing(item)
        y = iterate(itr.x, state)
        y === nothing && return nothing
        item, state = y
    end
    item, state
end

#@ base/missing.jl:252-252
IndexStyle(::Type{<:SkipMissing{T}}) where {T} = IndexStyle(T)

#@ base/missing.jl:253-254
eachindex(itr::SkipMissing) =
    Iterators.filter(i -> !ismissing(@inbounds(itr.x[i])), eachindex(itr.x))

#@ base/missing.jl:255-256
keys(itr::SkipMissing) =
    Iterators.filter(i -> !ismissing(@inbounds(itr.x[i])), keys(itr.x))

#@ base/missing.jl:257-261
@propagate_inbounds function getindex(itr::SkipMissing, I...)
    v = itr.x[I...]
    ismissing(v) && throw(MissingException(LazyString("the value at index ", I, " is missing")))
    v
end

#@ base/missing.jl:299-299
_mapreduce(f, op, ::IndexCartesian, itr::SkipMissing) = mapfoldl(f, op, itr)

#@ base/missing.jl:303-304
_mapreduce_impl_skipmissing(f, op, A::SkipMissing, ifirst::Integer, ilast::Integer) =
    _mapreduce_impl_skipmissing(f, op, A, ifirst, ilast, pairwise_blocksize(f, op))

#@ base/missing.jl:418-418
function coalesce end
