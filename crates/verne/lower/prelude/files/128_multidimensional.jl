# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/multidimensional.jl:1339-1349
function circcopy!(dest, src)
    dest === src && throw(ArgumentError("dest and src must be separate arrays"))
    indssrc, indsdest = axes(src), axes(dest)
    if (szsrc = map(length, indssrc)) != (szdest = map(length, indsdest))
        throw(DimensionMismatch("src and dest must have the same sizes (got $szsrc and $szdest)"))
    end
    isempty(src) && return dest
    shift = map((isrc, idest)->first(isrc)-first(idest), indssrc, indsdest)
    all(x->x==0, shift) && return copyto!(dest, src)
    _circcopy!(dest, (), indsdest, src, (), indssrc)
end

#@ base/multidimensional.jl:1352-1364
@inline function _circcopy!(dest, rdest, indsdest::Tuple{AbstractUnitRange,Vararg{Any}},
                            src,  rsrc,  indssrc::Tuple{AbstractUnitRange,Vararg{Any}})::typeof(dest)
    indd1, inds1 = indsdest[1], indssrc[1]
    l = length(indd1)
    s = mod(first(inds1)-first(indd1), l)
    sdf = first(indd1)+s
    rd1, rd2 = first(indd1):sdf-1, sdf:last(indd1)
    ssf = last(inds1)-s
    rs1, rs2 = first(inds1):ssf, ssf+1:last(inds1)
    tindsd, tindss = tail(indsdest), tail(indssrc)
    _circcopy!(dest, (rdest..., rd1), tindsd, src, (rsrc..., rs2), tindss)
    _circcopy!(dest, (rdest..., rd2), tindsd, src, (rsrc..., rs1), tindss)
end

#@ base/multidimensional.jl:1367-1369
function _circcopy!(dest, rdest, indsdest, src, rsrc, indssrc)
    copyto!(dest, CartesianIndices(rdest), src, CartesianIndices(rsrc))
end

#@ base/multidimensional.jl:1458-1459
@inline try_bool_conversion(x::Real) =
    x == 0 || x == 1 || throw(InexactError(:try_bool_conversion, Bool, x))

#@ base/multidimensional.jl:1460-1460
@inline unchecked_bool_convert(x::Real) = x == 1

#@ base/multidimensional.jl:1571-1574
@propagate_inbounds function setindex!(B::BitArray, X::AbstractArray,
        I0::DI0, I::Union{Int,AbstractUnitRange{Int},Colon}...) where {DI0<:Union{Colon,AbstractUnitRange{Int}}}
    _setindex!(IndexStyle(B), B, X, to_indices(B, (I0, I...))...)
end

#@ base/multidimensional.jl:1577-1584
function fill!(V::SubArray{Bool, <:Any, <:BitArray, <:Tuple{AbstractUnitRange{Int}}}, x)
    B = V.parent
    I0 = V.indices[1]
    l0 = length(I0)
    l0 == 0 && return V
    fill_chunks!(B.chunks, convert(Bool, x), first(I0), l0)
    return V
end

#@ base/multidimensional.jl:1586-1587
fill!(V::SubArray{Bool, <:Any, <:BitArray, <:Tuple{AbstractUnitRange{Int}, Vararg{Union{Int,AbstractUnitRange{Int}}}}}, x) =
    (_unsafe_fill_indices!(V.parent, x, V.indices...); V)

#@ base/multidimensional.jl:1640-1640
@propagate_inbounds isassigned(A::AbstractArray, i::CartesianIndex) = isassigned(A, Tuple(i)...)

#@ base/multidimensional.jl:1641-1643
@propagate_inbounds function isassigned(A::AbstractArray, i::Union{Integer, CartesianIndex}...)
    return isassigned(A, CartesianIndex(to_indices(A, i)))
end

#@ base/multidimensional.jl:1644-1666
@inline function isassigned(A::AbstractArray, i::Integer...)
    # convert to valid indices, checking for Bool
    inds = to_indices(A, i)
    @boundscheck checkbounds(Bool, A, inds...) || return false
    S = IndexStyle(A)
    ninds = length(inds)
    if (isa(S, IndexLinear) && ninds != 1)
        return @inbounds isassigned(A, _to_linear_index(A, inds...))
    elseif (!isa(S, IndexLinear) && ninds != ndims(A))
        return @inbounds isassigned(A, _to_subscript_indices(A, inds...)...)
    else
       try
            A[inds...]
            true
        catch e
            if isa(e, BoundsError) || isa(e, UndefRefError)
                return false
            else
                rethrow()
            end
        end
    end
end

#@ base/multidimensional.jl:1681-1681
checkdims_perm(P::AbstractArray{TP,N}, B::AbstractArray{TB,N}, perm) where {TP,TB,N} = checkdims_perm(axes(P), axes(B), perm)

#@ base/multidimensional.jl:1682-1689
function checkdims_perm(indsP::NTuple{N, AbstractUnitRange}, indsB::NTuple{N, AbstractUnitRange}, perm) where {N}
    length(perm) == N || throw(ArgumentError(LazyString("expected permutation of size ", N, ", but length(perm)=", length(perm))))
    isperm(perm) || throw(ArgumentError("input is not a permutation"))
    for i in eachindex(perm)
        indsP[i] == indsB[perm[i]] || throw(DimensionMismatch("destination tensor of incorrect size"))
    end
    nothing
end

#@ base/multidimensional.jl:1691-1717 made 1692 signature
function permutedims!(P::(BitArray){N}, B::(BitArray){N}, perm) where N
    Core._unheld_body()
end

#@ base/multidimensional.jl:1723-1725
struct Prehashed
    hash::UInt
end

#@ base/multidimensional.jl:1726-1726
hash(x::Prehashed) = x.hash

#@ base/multidimensional.jl:1767-1767
unique(A::AbstractArray; dims::D = :) where {D<:Union{Colon,Integer}} = _unique_dims(A, dims)

#@ base/multidimensional.jl:1769-1769
_unique_dims(A::AbstractArray, dims::Colon) = invoke(unique, Tuple{Any}, A)

#@ base/multidimensional.jl:1972-1982
function sortslices(A::AbstractArray; dims::Union{Integer, Tuple{Vararg{Integer}}}, kws...)
    if A isa Matrix && dims isa Integer && dims == 1
        # TODO: remove once the generic version becomes as fast or faster
        perm = sortperm(eachslice(A; dims); kws...)
        return A[perm, :]
    end

    B = similar(A)
    _sortslices!(B, A, Val{dims}(); kws...)
    B
end

#@ base/multidimensional.jl:1984-1993
function _sortslices!(B, A, ::Val{dims}; kws...) where dims
    ves = vec(eachslice(A; dims))
    perm = sortperm(ves; kws...)
    bes = eachslice(B; dims)

    # TODO for further optimization: traverse in memory order
    for (slice, i) in zip(eachslice(B; dims), perm)
        slice .= ves[i]
    end
end

#@ base/multidimensional.jl:1995-1995
getindex(b::Ref, ::CartesianIndex{0}) = getindex(b)

#@ base/multidimensional.jl:1996-1996
setindex!(b::Ref, x, ::CartesianIndex{0}) = setindex!(b, x)

#@ base/multidimensional.jl:2000-2061 signature
function _hash_fib(A, h::UInt)
    Core._unheld_body()
end

#@ base/multidimensional.jl:2080-2086
@inline function union_split(f, @nospecialize(x), ts::Tuple{Val{T}, Vararg{Val,N}}, args...) where {T, N}
    if x isa T
        f(x, args...)
    else
        union_split(f, x, Base.tail(ts), args...)
    end
end

#@ base/multidimensional.jl:2087-2087
@inline union_split(f, x, ::Tuple{}, args::Vararg{Any, N}) where {N} = f(x, args...)

#@ base/multidimensional.jl:2089-2123 signature
function hash_shaped(A, h0::UInt, eltype_hint=())
    Core._unheld_body()
end

#@ base/multidimensional.jl:2125-2125
const hash_abstractarray_seed = UInt === UInt64 ? 0x7e2d6fb6448beb77 : 0xd4514ce5

#@ base/multidimensional.jl:2126-2126
hash(A::AbstractArray, h::UInt) = hash_shaped(A, h ⊻ hash_abstractarray_seed)
