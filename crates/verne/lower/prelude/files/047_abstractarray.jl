# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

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

#@ base/abstractarray.jl:3520-3527
function map!(f::F, dest::AbstractArray, A::AbstractArray, B::AbstractArray) where F
    for (i, j, k) in zip(eachindex(dest), eachindex(A), eachindex(B))
        @inbounds a, b = A[j], B[k]
        val = f(a, b)
        @inbounds dest[i] = val
    end
    return dest
end

#@ base/abstractarray.jl:3531-3531
@inline ith_all(i, ::Tuple{}) = ()

#@ base/abstractarray.jl:3532-3535
function ith_all(i, as)
    @_propagate_inbounds_meta
    return (as[1][i], ith_all(i, tail(as))...)
end
