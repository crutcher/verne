# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/abstractarray.jl:2990-2996
function _typed_stack(dims::Integer, ::Type{T}, ::Type{S}, ::HasShape{N}, A) where {T,S,N}
    if dims == N+1
        _typed_stack(:, T, S, A, (_vec_axis(A),))
    else
        _dim_stack(dims, T, S, A)
    end
end

#@ base/abstractarray.jl:2997-2998
_typed_stack(dims::Integer, ::Type{T}, ::Type{S}, ::IteratorSize, A) where {T,S} =
    _dim_stack(dims, T, S, A)

#@ base/abstractarray.jl:3000-3000
_vec_axis(A, ax=_iterator_axes(A)) = length(ax) == 1 ? only(ax) : OneTo(prod(length, ax; init=1))

#@ base/abstractarray.jl:3002-3015
function _dim_stack(dims::Integer, ::Type{T}, ::Type{S}, A) where {T,S}
    xit = Iterators.peel(A)
    nothing === xit && return _empty_stack(dims, T, S, A)
    x1, xrest = xit
    ax1 = _iterator_axes(x1)
    N1 = length(ax1)+1
    dims in 1:N1 || throw(ArgumentError(LazyString("cannot stack slices ndims(x) = ", N1-1, " along dims = ", dims)))

    newaxis = _vec_axis(A)
    outax = ntuple(d -> d==dims ? newaxis : ax1[d - (d>dims)], N1)
    B = similar(_ensure_array(x1), T, outax...)
    _dim_stack!(Int(dims), B, x1, xrest)
    B
end

#@ base/abstractarray.jl:3023-3044
function _dim_stack!(dims::Int, B::AbstractArray, x1, xrest)
    before = after = 1
    for d in 1:ndims(B)
        if d < dims
            before *= size(B, d)
        elseif d > dims
            after *= size(B, d)
        end
    end
    # Linear distance in B between consecutive blocks of `before` elements of one slice
    stride = before * size(B, dims)
    # Linear index in B of the first element of the current slice
    off = firstindex(B)
    _dim_stack_slice!(B, x1, off, before, after, stride)
    ax1 = _iterator_axes(x1)
    for x in xrest
        _stack_size_check(x, ax1)
        off += before
        _dim_stack_slice!(B, x, off, before, after, stride)
    end
    return nothing
end

#@ base/abstractarray.jl:3050-3080
@inline function _dim_stack_slice!(B::AbstractArray, x, off::Int, before::Int, after::Int, stride::Int)
    if x isa AbstractArray && IndexStyle(B, x) isa IndexLinear
        # The size check guarantees length(x) == before * after
        xi = firstindex(x)  # linear index in x of the start of the current block
        if before == 1  # e.g. dims == 1: a strided copy
            @inbounds for j in 0:after-1
                B[off + j * stride] = x[xi + j]
            end
            return nothing
        end
        for hi in 0:after-1
            @inbounds for lo in 0:before-1
                B[off + lo] = x[xi + lo]
            end
            off += stride
            xi += before
        end
    else
        # Same as above, but for slices which can only be iterated
        lo = 0  # position within the current block
        for v in x
            B[off + lo] = v
            lo += 1
            if lo == before
                lo = 0
                off += stride
            end
        end
    end
    return nothing
end

#@ base/abstractarray.jl:3082-3089
@inline function _stack_size_check(x, ax1::Tuple)
    if _iterator_axes(x) != ax1
        uax1 = map(UnitRange, ax1)
        uaxN = map(UnitRange, _iterator_axes(x))
        throw(DimensionMismatch(
            LazyString("stack expects uniform slices, got axes(x) == ", uaxN, " while first had ", uax1)))
    end
end

#@ base/abstractarray.jl:3091-3091
_ensure_array(x::AbstractArray) = x

#@ base/abstractarray.jl:3092-3092
_ensure_array(x) = 1:0  # passed to similar, makes stack's output an Array

#@ base/abstractarray.jl:3094-3094
_empty_stack(_...) = throw(ArgumentError("`stack` on an empty collection is not allowed"))

#@ base/abstractarray.jl:3099-3110
function isequal(A::AbstractArray, B::AbstractArray)
    if A === B return true end
    if axes(A) != axes(B)
        return false
    end
    for (a, b) in zip(A, B)
        if !isequal(a, b)
            return false
        end
    end
    return true
end

#@ base/abstractarray.jl:3112-3121
function cmp(A::AbstractVector, B::AbstractVector)
    ai1, bi1 = firstindex(A), firstindex(B)
    isequal(ai1, bi1) || return cmp(ai1, bi1)
    for (a, b) in zip(A, B)
        if !isequal(a, b)
            return isless(a, b) ? -1 : 1
        end
    end
    return cmp(length(A), length(B))
end

#@ base/abstractarray.jl:3128-3130
function isless(A::AbstractArray{<:Any,0}, B::AbstractArray{<:Any,0})
    isless(only(A), only(B))
end

#@ base/abstractarray.jl:3138-3138
isless(A::AbstractVector, B::AbstractVector) = cmp(A, B) < 0

#@ base/abstractarray.jl:3140-3140
OrderStyle(::Type{<:AbstractVector{T}}) where {T} = OrderStyle(T)

#@ base/abstractarray.jl:3142-3156
function (==)(A::AbstractArray, B::AbstractArray)
    if axes(A) != axes(B)
        return false
    end
    anymissing = false
    for (a, b) in zip(A, B)
        eq = (a == b)
        if ismissing(eq)
            anymissing = true
        elseif !eq
            return false
        end
    end
    return anymissing ? missing : true
end

#@ base/abstractarray.jl:3160-3163
function _sub2ind(A::AbstractArray, I...)
    @inline
    _sub2ind(axes(A), I...)
end

#@ base/abstractarray.jl:3165-3168
function _ind2sub(A::AbstractArray, ind)
    @inline
    _ind2sub(axes(A), ind)
end

#@ base/abstractarray.jl:3171-3171
_sub2ind(::Tuple{}) = 1

#@ base/abstractarray.jl:3174-3174
_sub2ind(::Tuple{}, I::Integer...) = (@inline; _sub2ind_recurse((), 1, 1, I...))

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

#@ base/abstractarray.jl:3200-3200
offsetin(i, l::Integer) = i-1

#@ base/abstractarray.jl:3201-3201
offsetin(i, r::AbstractUnitRange) = i-first(r)

#@ base/abstractarray.jl:3203-3203
_ind2sub(::Tuple{}, ind::Integer) = (@inline; ind == 1 ? () : throw(BoundsError()))

#@ base/abstractarray.jl:3208-3208
_ind2sub(inds::Tuple{OneTo}, ind::Integer) = (ind,)

#@ base/abstractarray.jl:3210-3210
_ind2sub_recurse(::Tuple{}, ind) = (ind+1,)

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

#@ base/abstractarray.jl:3300-3300
foreach(f, itr) = (for x in itr; f(x); end; nothing)

#@ base/abstractarray.jl:3301-3301
foreach(f, itr, itrs...) = (for z in zip(itr, itrs...); f(z...); end; nothing)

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
