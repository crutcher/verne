# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/abstractarray.jl:3177-3177
_sub2ind(dims::DimsInteger, I::Integer...) = (@inline; _sub2ind_recurse(dims, 1, 1, I...))

#@ base/abstractarray.jl:3178-3178
_sub2ind(inds::Indices, I::Integer...) = (@inline; _sub2ind_recurse(inds, 1, 1, I...))

#@ base/abstractarray.jl:3181-3182
_sub2ind(inds::Indices{1}, I::Integer...) =
    throw(ArgumentError("Linear indexing is not defined for one-dimensional arrays"))

#@ base/abstractarray.jl:3183-3183
_sub2ind(inds::Tuple{OneTo}, I::Integer...) = (@inline; _sub2ind_recurse(inds, 1, 1, I...)) # only OneTo is safe

#@ base/abstractarray.jl:3184-3184
_sub2ind(inds::Tuple{OneTo}, i::Integer)    = i

#@ base/abstractarray.jl:3186-3186
_sub2ind_recurse(::Any, L, ind) = ind

#@ base/abstractarray.jl:3187-3190
function _sub2ind_recurse(::Tuple{}, L, ind, i::Integer, I::Integer...)
    @inline
    _sub2ind_recurse((), L, ind+(i-1)*L, I...)
end

#@ base/abstractarray.jl:3191-3195
function _sub2ind_recurse(inds, L, ind, i::Integer, I::Integer...)
    @inline
    r1 = inds[1]
    _sub2ind_recurse(tail(inds), nextL(L, r1), ind+offsetin(i, r1)*L, I...)
end

#@ base/abstractarray.jl:3197-3197
nextL(L, l::Integer) = L*l

#@ base/abstractarray.jl:3198-3198
nextL(L, r::AbstractUnitRange) = L*length(r)

#@ base/abstractarray.jl:3199-3199
nextL(L, r::Slice) = L*length(r.indices)

#@ base/abstractarray.jl:3200-3200
offsetin(i, l::Integer) = i-1

#@ base/abstractarray.jl:3201-3201
offsetin(i, r::AbstractUnitRange) = i-first(r)

#@ base/abstractarray.jl:3203-3203
_ind2sub(::Tuple{}, ind::Integer) = (@inline; ind == 1 ? () : throw(BoundsError()))

#@ base/abstractarray.jl:3204-3204
_ind2sub(dims::DimsInteger, ind::Integer) = (@inline; _ind2sub_recurse(dims, ind-1))

#@ base/abstractarray.jl:3205-3205
_ind2sub(inds::Indices, ind::Integer)     = (@inline; _ind2sub_recurse(inds, ind-1))

#@ base/abstractarray.jl:3206-3207
_ind2sub(inds::Indices{1}, ind::Integer) =
    throw(ArgumentError("Linear indexing is not defined for one-dimensional arrays"))

#@ base/abstractarray.jl:3208-3208
_ind2sub(inds::Tuple{OneTo}, ind::Integer) = (ind,)

#@ base/abstractarray.jl:3210-3210
_ind2sub_recurse(::Tuple{}, ind) = (ind+1,)

#@ base/abstractarray.jl:3211-3214
function _ind2sub_recurse(indslast::NTuple{1}, ind)
    @inline
    (_lookup(ind, indslast[1]),)
end

#@ base/abstractarray.jl:3215-3220
function _ind2sub_recurse(inds, ind)
    @inline
    r1 = inds[1]
    indnext, indsub = divrem(ind, _indexlength(r1))
    (_lookup(indsub, r1), _ind2sub_recurse(tail(inds), indnext)...)
end

#@ base/abstractarray.jl:3222-3222
_indexlength(d::Integer) = d

#@ base/abstractarray.jl:3223-3223
_indexlength(r::AbstractUnitRange) = length(r)

#@ base/abstractarray.jl:3224-3224
_lookup(ind, d::Integer) = ind+1

#@ base/abstractarray.jl:3225-3225
_lookup(ind, r::AbstractUnitRange) = ind+first(r)

#@ base/abstractarray.jl:3228-3230
function _sub2ind(inds::Indices{1}, I1::AbstractVector{T}, I::AbstractVector{T}...) where T<:Integer
    throw(ArgumentError("Linear indexing is not defined for one-dimensional arrays"))
end

#@ base/abstractarray.jl:3231-3232
_sub2ind(inds::Tuple{OneTo}, I1::AbstractVector{T}, I::AbstractVector{T}...) where {T<:Integer} =
    _sub2ind_vecs(inds, I1, I...)

#@ base/abstractarray.jl:3235-3244
function _sub2ind_vecs(inds, I::AbstractVector...)
    I1 = I[1]
    Iinds = axes1(I1)
    for j = 2:length(I)
        axes1(I[j]) == Iinds || throw(DimensionMismatch("indices of I[1] ($(Iinds)) does not match indices of I[$j] ($(axes1(I[j])))"))
    end
    Iout = similar(I1)
    _sub2ind!(Iout, inds, Iinds, I)
    Iout
end

#@ base/abstractarray.jl:3246-3253
function _sub2ind!(Iout, inds, Iinds, I)
    @noinline
    for i in Iinds
        # Iout[i] = _sub2ind(inds, map(Ij -> Ij[i], I)...)
        Iout[i] = sub2ind_vec(inds, i, I)
    end
    Iout
end

#@ base/abstractarray.jl:3255-3255
sub2ind_vec(inds, i, I) = (@inline; _sub2ind(inds, _sub2ind_vec(i, I...)...))

#@ base/abstractarray.jl:3256-3256
_sub2ind_vec(i, I1, I...) = (@inline; (I1[i], _sub2ind_vec(i, I...)...))

#@ base/abstractarray.jl:3257-3257
_sub2ind_vec(i) = ()

#@ base/abstractarray.jl:3259-3268
function _ind2sub(inds::Union{DimsInteger{N},Indices{N}}, ind::AbstractVector{<:Integer}) where N
    t = ntuple(_->similar(ind),Val(N))
    for (i,idx) in pairs(IndexLinear(), ind)
        sub = _ind2sub(inds, idx)
        for j = 1:N
            t[j][i] = sub[j]
        end
    end
    t
end

#@ base/abstractarray.jl:3300-3300
foreach(f, itr) = (for x in itr; f(x); end; nothing)

#@ base/abstractarray.jl:3301-3301
foreach(f, itr, itrs...) = (for z in zip(itr, itrs...); f(z...); end; nothing)

#@ base/abstractarray.jl:3378-3441
@constprop :aggressive function mapslices(f, A::AbstractArray; dims)
    isempty(dims) && return map(f, A)

    for d in dims
        d isa Integer || throw(ArgumentError("mapslices: dimension must be an integer, got $d"))
        d >= 1 || throw(ArgumentError("mapslices: dimension must be ≥ 1, got $d"))
        # Indexing a matrix M[:,1,:] produces a 1-column matrix, but dims=(1,3) here
        # would otherwise ignore 3, and slice M[:,i]. Previously this gave error:
        # BoundsError: attempt to access 2-element Vector{Any} at index [3]
        d > ndims(A) && throw(ArgumentError("mapslices does not accept dimensions > ndims(A) = $(ndims(A)), got $d"))
    end
    dim_mask = ntuple(d -> d in dims, ndims(A))

    # Apply the function to the first slice in order to determine the next steps
    idx1 = ntuple(d -> d in dims ? (:) : firstindex(A,d), ndims(A))
    Aslice = A[idx1...]
    r1 = f(Aslice)

    res1 = if r1 isa AbstractArray && ndims(r1) > 0
        n = sum(dim_mask)
        if ndims(r1) > n && any(ntuple(d -> size(r1,d+n)>1, ndims(r1)-n))
            s = size(r1)[1:n]
            throw(DimensionMismatch("mapslices cannot assign slice f(x) of size $(size(r1)) into output of size $s"))
        end
        r1
    else
        # If the result of f on a single slice is a scalar then we add singleton
        # dimensions. When adding the dimensions, we have to respect the
        # index type of the input array (e.g. in the case of OffsetArrays)
        _res1 = similar(Aslice, typeof(r1), reduced_indices(Aslice, 1:ndims(Aslice)))
        _res1[begin] = r1
        _res1
    end

    # Determine result size and allocate. We always pad ndims(res1) out to length(dims):
    din = Ref(0)
    Rsize = ntuple(ndims(A)) do d
        if d in dims
            axes(res1, din[] += 1)
        else
            axes(A,d)
        end
    end
    R = similar(res1, Rsize)

    # Determine iteration space. It will be convenient in the loop to mask N-dimensional
    # CartesianIndices, with some trivial dimensions:
    itershape = ntuple(d -> d in dims ? Base.OneTo(1) : axes(A,d), ndims(A))
    indices = Iterators.drop(CartesianIndices(itershape), 1)

    # That skips the first element, which we already have:
    ridx = ntuple(d -> d in dims ? Slice(axes(R,d)) : firstindex(A,d), ndims(A))
    concatenate_setindex!(R, res1, ridx...)

    # In some cases, we can re-use the first slice for a dramatic performance
    # increase. The slice itself must be mutable and the result cannot contain
    # any mutable containers. The following errs on the side of being overly
    # strict (#18570 & #21123).
    safe_for_reuse = isa(Aslice, StridedArray) &&
                     (isa(r1, Number) || (isa(r1, AbstractArray) && eltype(r1) <: Number))

    _inner_mapslices!(R, indices, f, A, dim_mask, Aslice, safe_for_reuse)
    return R
end

#@ base/abstractarray.jl:3443-3468
@noinline function _inner_mapslices!(R, indices, f, A, dim_mask, Aslice, safe_for_reuse)
    must_extend = any(dim_mask .& (size(R) .> 1))
    if safe_for_reuse
        # when f returns an array, R[ridx...] = f(Aslice) line copies elements,
        # so we can reuse Aslice
        for I in indices
            idx = ifelse.(dim_mask, Slice.(axes(A)), Tuple(I))
            _unsafe_getindex!(Aslice, A, idx...)
            r = f(Aslice)
            if r isa AbstractArray || must_extend
                ridx = ifelse.(dim_mask, Slice.(axes(R)), Tuple(I))
                concatenate_setindex!(R, r, ridx...)
            else
                ridx = ifelse.(dim_mask, first.(axes(R)), Tuple(I))
                R[ridx...] = r
            end
        end
    else
        # we can't guarantee safety (#18524), so allocate new storage for each slice
        for I in indices
            idx = ifelse.(dim_mask, Slice.(axes(A)), Tuple(I))
            ridx = ifelse.(dim_mask, Slice.(axes(R)), Tuple(I))
            concatenate_setindex!(R, f(A[idx...]), ridx...)
        end
    end
end

#@ base/abstractarray.jl:3470-3470
concatenate_setindex!(R, v, I...) = (R[I...] .= (v,); R)

#@ base/abstractarray.jl:3471-3471
concatenate_setindex!(R, X::AbstractArray, I...) = (R[I...] = X)

#@ base/abstractarray.jl:3475-3481
function map!(f::F, dest::AbstractArray, A::AbstractArray) where F
    for (i,j) in zip(eachindex(dest),eachindex(A))
        val = f(@inbounds A[j])
        @inbounds dest[i] = val
    end
    return dest
end

#@ base/abstractarray.jl:3484-3484
map(f, A::AbstractArray) = collect_similar(A, Generator(f,A))

#@ base/abstractarray.jl:3486-3486
mapany(f, A::AbstractArray) = map!(f, Vector{Any}(undef, length(A)), A)

#@ base/abstractarray.jl:3487-3487
mapany(f, itr) = Any[f(x) for x in itr]

#@ base/abstractarray.jl:3514-3514
map(f, A) = collect(Generator(f,A)) # default to returning an Array for `map` on general iterators

#@ base/abstractarray.jl:3516-3516
map(f, ::AbstractDict) = error("map is not defined on dictionaries")

#@ base/abstractarray.jl:3517-3517
map(f, ::AbstractSet) = error("map is not defined on sets")
