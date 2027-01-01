# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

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

#@ base/abstractarray.jl:3537-3553
function map_n!(f::F, dest::AbstractArray, As) where F
    idxs = LinearIndices(dest)
    if all(x -> LinearIndices(x) == idxs, As)
        for i in idxs
            @inbounds as = ith_all(i, As)
            val = f(as...)
            @inbounds dest[i] = val
        end
    else
        for (i, Is...) in zip(eachindex(dest), map(eachindex, As)...)
            as = ntuple(j->getindex(As[j], Is[j]), length(As))
            val = f(as...)
            dest[i] = val
        end
    end
    return dest
end

#@ base/abstractarray.jl:3586-3589
function map!(f::F, dest::AbstractArray, As::AbstractArray...) where {F}
    @assert !isempty(As) "should dispatch to map!(f, A)"
    map_n!(f, dest, As)
end

#@ base/abstractarray.jl:3611-3611
map!(f::F, inout::AbstractArray) where F = map!(f, inout, inout)

#@ base/abstractarray.jl:3638-3638
map(f, it, iters...) = collect(Generator(f, it, iters...))

#@ base/abstractarray.jl:3642-3649
function push!(a::AbstractVector{T}, item) where T
    # convert first so we don't grow the array if the assignment won't work
    itemT = item isa T ? item : convert(T, item)::T
    new_length = length(a) + 1
    resize!(a, new_length)
    a[end] = itemT
    return a
end

#@ base/abstractarray.jl:3652-3657
function push!(a::AbstractVector{Any}, @nospecialize x)
    new_length = length(a) + 1
    resize!(a, new_length)
    a[end] = x
    return a
end

#@ base/abstractarray.jl:3658-3668
function push!(a::AbstractVector{Any}, @nospecialize x...)
    @_terminates_locally_meta
    na = length(a)
    nx = length(x)
    resize!(a, na + nx)
    e = lastindex(a) - nx
    for i = 1:nx
        a[e+i] = x[i]
    end
    return a
end

#@ base/abstractarray.jl:3672-3672
push!(A, a, b) = push!(push!(A, a), b)

#@ base/abstractarray.jl:3673-3673
push!(A, a, b, c...) = push!(push!(A, a, b), c...)

#@ base/abstractarray.jl:3674-3674
pushfirst!(A, a, b) = pushfirst!(pushfirst!(A, b), a)

#@ base/abstractarray.jl:3675-3675
pushfirst!(A, a, b, c...) = pushfirst!(pushfirst!(A, c...), a, b)

#@ base/abstractarray.jl:3678-3678
sizehint!(a::AbstractVector, _) = a

#@ base/abstractarray.jl:3681-3686
function rest(a::AbstractArray{T}, state...) where {T}
    v = Vector{T}(undef, 0)
    # assume only very few items are taken from the front
    sizehint!(v, length(a))
    return foldl(push!, Iterators.rest(a, state...), init=v)
end

#@ base/abstractarray.jl:3692-3708
function _keepat!(a::AbstractVector, inds)
    local prev
    i = firstindex(a)
    for k in inds
        if @isdefined(prev)
            prev < k || throw(ArgumentError("indices must be unique and sorted"))
        end
        ak = a[k] # must happen even when i==k for bounds checking
        if i != k
            @inbounds a[i] = ak # k > i, so a[i] is inbounds
        end
        prev = k
        i = nextind(a, i)
    end
    deleteat!(a, i:lastindex(a))
    return a
end
