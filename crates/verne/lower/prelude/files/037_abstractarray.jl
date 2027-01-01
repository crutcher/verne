# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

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

#@ base/abstractarray.jl:3710-3722
function _keepat!(a::AbstractVector, m::AbstractVector{Bool})
    length(m) == length(a) || throw(BoundsError(a, m))
    j = firstindex(a)
    for i in eachindex(a, m)
        @inbounds begin
            if m[i]
                i == j || (a[j] = a[i])
                j = nextind(a, j)
            end
        end
    end
    deleteat!(a, j:lastindex(a))
end

#@ base/abstractarray.jl:3749-3759
function circshift!(a::AbstractVector, shift::Integer)
    n = length(a)
    n == 0 && return a
    shift = mod(shift, n)
    shift == 0 && return a
    l = lastindex(a)
    reverse!(a, firstindex(a), l-shift)
    reverse!(a, l-shift+1, lastindex(a))
    reverse!(a)
    return a
end
