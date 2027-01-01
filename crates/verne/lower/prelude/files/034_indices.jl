# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/indices.jl:486-487
LinearIndices(inds::NTuple{N,Union{<:Integer,AbstractUnitRange{<:Integer}}}) where {N} =
    LinearIndices(map(_convert2ind, inds))

#@ base/indices.jl:490-490
_convert2ind(i::Integer) = oneto(i)

#@ base/indices.jl:491-491
_convert2ind(ind::AbstractUnitRange) = ind

#@ base/indices.jl:493-494
indices_promote_type(::Type{R1}, ::Type{R2}) where {N, R1<:NTuple{N,Any}, R2<:NTuple{N,Any}} =
    Tuple{map(promote_type, fieldtypes(R1), fieldtypes(R2))...}

#@ base/indices.jl:496-497
promote_rule(::Type{LinearIndices{N,R1}}, ::Type{LinearIndices{N,R2}}) where {N,R1,R2} =
    LinearIndices{N,indices_promote_type(R1,R2)}

#@ base/indices.jl:498-499
promote_rule(a::Type{Slice{T1}}, b::Type{Slice{T2}}) where {T1,T2} =
    el_same(promote_type(T1, T2), a, b)

#@ base/indices.jl:500-501
promote_rule(a::Type{IdentityUnitRange{T1}}, b::Type{IdentityUnitRange{T2}}) where {T1,T2} =
    el_same(promote_type(T1, T2), a, b)

#@ base/indices.jl:504-504
IndexStyle(::Type{<:LinearIndices}) = IndexLinear()

#@ base/indices.jl:505-505
axes(iter::LinearIndices) = map(axes1, iter.indices)

#@ base/indices.jl:506-506
size(iter::LinearIndices) = map(length, iter.indices)

#@ base/indices.jl:507-507
isassigned(iter::LinearIndices, i::Int) = checkbounds(Bool, iter, i)

#@ base/indices.jl:508-512
function getindex(iter::LinearIndices, i::Int)
    @inline
    @boundscheck checkbounds(iter, i)
    i
end

#@ base/indices.jl:513-517
function getindex(iter::LinearIndices, i::AbstractRange{<:Integer})
    @inline
    @boundscheck checkbounds(iter, i)
    @inbounds isa(iter, LinearIndices{1}) ? axes1(iter.indices[1])[i] : (first(iter):last(iter))[i]
end

#@ base/indices.jl:518-518
copy(iter::LinearIndices) = iter

#@ base/indices.jl:522-522
iterate(iter::LinearIndices, i=1) = i > length(iter) ? nothing : (i, i+1)

#@ base/indices.jl:525-525
first(iter::LinearIndices) = 1

#@ base/indices.jl:527-527
last(iter::LinearIndices) = (@inline; length(iter))
