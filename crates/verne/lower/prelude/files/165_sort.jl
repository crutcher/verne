# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/sort.jl:2186-2222
function sort!(A::AbstractArray{T};
               dims::Integer,
               alg::Algorithm=defalg(A),
               lt=isless,
               by=identity,
               rev::Union{Bool,Nothing}=nothing,
               order::Ordering=Forward, # TODO stop eagerly over-allocating.
               scratch::Union{Vector{T}, Nothing}=size(A, dims) < 10 ? nothing : Vector{T}(undef, size(A, dims))) where T
    nd = ndims(A)
    1 <= dims <= nd || throw(ArgumentError("dimension out of range"))
    alg2 = maybe_apply_initial_optimizations(alg)
    order2 = ord(lt, by, rev, order)
    foreach(ntuple(Val, nd)) do d
        get_value(d) == dims || return
        # We assume that an Integer between 1 and nd must be equal to one of the
        # values 1:nd. If this assumption is false, then what's an integer? and
        # also sort! will silently do nothing.

        idxs = CartesianIndices(ntuple(i -> i == get_value(d) ? 1 : axes(A, i), ndims(A)))
        get_view(idx) = view(A, ntuple(i -> i == get_value(d) ? Colon() : idx[i], ndims(A))...)
        if d == Val(1) || size(A, get_value(d)) < 30
            for idx in idxs
                sort!(get_view(idx); alg=alg2, order=order2, scratch)
            end
        else
            v = similar(get_view(first(idxs)))
            for idx in idxs
                vw = get_view(idx)
                v .= vw
                sort!(v; alg=alg2, order=order2, scratch)
                vw .= v
            end
        end
        A
    end
    A
end

#@ base/sort.jl:2223-2223
get_value(::Val{x}) where x = x

#@ base/sort.jl:2236-2236
UIntMappable(T::Type, order::Ordering) = nothing

#@ base/sort.jl:2250-2250
function uint_map end

#@ base/sort.jl:2260-2260
function uint_unmap end

#@ base/sort.jl:2266-2266
uint_map(x::Unsigned, ::ForwardOrdering) = x

#@ base/sort.jl:2267-2267
uint_unmap(::Type{T}, u::T, ::ForwardOrdering) where T <: Unsigned = u

#@ base/sort.jl:2269-2270
uint_map(x::Signed, ::ForwardOrdering) =
    unsigned(xor(x, typemin(x)))

#@ base/sort.jl:2271-2272
uint_unmap(::Type{T}, u::Unsigned, ::ForwardOrdering) where T <: Signed =
    xor(signed(u), typemin(T))

#@ base/sort.jl:2274-2274
UIntMappable(T::BitIntegerType, ::ForwardOrdering) = unsigned(T)

#@ base/sort.jl:2281-2281
uint_map(x::Char, ::ForwardOrdering) = reinterpret(UInt32, x)

#@ base/sort.jl:2282-2282
uint_unmap(::Type{Char}, u::UInt32, ::ForwardOrdering) = reinterpret(Char, u)

#@ base/sort.jl:2283-2283
UIntMappable(::Type{Char}, ::ForwardOrdering) = UInt32

#@ base/sort.jl:2286-2286
uint_map(x, rev::ReverseOrdering) = ~uint_map(x, rev.fwd)

#@ base/sort.jl:2287-2287
uint_unmap(T::Type, u::Unsigned, rev::ReverseOrdering) = uint_unmap(T, ~u, rev.fwd)

#@ base/sort.jl:2288-2288
UIntMappable(T::Type, order::ReverseOrdering) = UIntMappable(T, order.fwd)

#@ base/sort.jl:2294-2300
function uint_map!(v::AbstractVector, lo::Integer, hi::Integer, order::Ordering)
    u = reinterpret(UIntMappable(eltype(v), order), v)
    @inbounds for i in lo:hi
        u[i] = uint_map(v[i], order)
    end
    u
end

#@ base/sort.jl:2302-2309
function uint_unmap!(v::AbstractVector, u::AbstractVector{U}, lo::Integer, hi::Integer,
                     order::Ordering, offset::U=zero(U),
                     index_offset::Integer=0) where U <: Unsigned
    @inbounds for i in lo:hi
        v[i] = uint_unmap(eltype(v), u[i+index_offset]+offset, order)
    end
    v
end

#@ base/sort.jl:2317-2317
struct QuickSortAlg     <: Algorithm end

#@ base/sort.jl:2318-2318
struct MergeSortAlg     <: Algorithm end

#@ base/sort.jl:2355-2357
struct PartialQuickSort{T <: Union{Integer,OrdinalRange}} <: Algorithm
    k::T
end

#@ base/sort.jl:2373-2373
const QuickSort     = QuickSortAlg()

#@ base/sort.jl:2393-2393
const MergeSort     = MergeSortAlg()

#@ base/sort.jl:2395-2395
maybe_apply_initial_optimizations(alg::Algorithm) = alg

#@ base/sort.jl:2396-2396
maybe_apply_initial_optimizations(alg::QuickSortAlg) = InitialOptimizations(alg)

#@ base/sort.jl:2397-2397
maybe_apply_initial_optimizations(alg::MergeSortAlg) = InitialOptimizations(alg)

#@ base/sort.jl:2398-2398
maybe_apply_initial_optimizations(alg::InsertionSortAlg) = InitialOptimizations(alg)

#@ base/sort.jl:2408-2428
@inline function selectpivot!(v::AbstractVector, lo::Integer, hi::Integer, o::Ordering)
    @inbounds begin
        mi = midpoint(lo, hi)

        # sort v[mi] <= v[lo] <= v[hi] such that the pivot is immediately in place
        if lt(o, v[lo], v[mi])
            v[mi], v[lo] = v[lo], v[mi]
        end

        if lt(o, v[hi], v[lo])
            if lt(o, v[hi], v[mi])
                v[hi], v[lo], v[mi] = v[lo], v[mi], v[hi]
            else
                v[hi], v[lo] = v[lo], v[hi]
            end
        end

        # return the pivot
        return v[lo]
    end
end

#@ base/sort.jl:2434-2451
function partition!(v::AbstractVector, lo::Integer, hi::Integer, o::Ordering)
    pivot = selectpivot!(v, lo, hi, o)
    # pivot == v[lo], v[hi] > pivot
    i, j = lo, hi
    @inbounds while true
        i += 1; j -= 1
        while lt(o, v[i], pivot); i += 1; end;
        while lt(o, pivot, v[j]); j -= 1; end;
        i >= j && break
        v[i], v[j] = v[j], v[i]
    end
    v[j], v[lo] = pivot, v[j]

    # v[j] == pivot
    # v[k] >= pivot for k > j
    # v[i] <= pivot for i < j
    return j
end

#@ base/sort.jl:2453-2456
function sort!(v::AbstractVector, lo::Integer, hi::Integer, a::QuickSortAlg, o::Ordering)
    checkbounds(v, lo:hi)
    _quicksort!(v, lo, hi, a, o)
end

#@ base/sort.jl:2458-2477
function _quicksort!(v::AbstractVector, lo::Integer, hi::Integer, a::QuickSortAlg, o::Ordering)
    @inbounds while lo < hi
        if hi-lo <= SMALL_THRESHOLD
            _sort!(v, SMALL_ALGORITHM, o, (; lo, hi, scratch=nothing))
            return v
        end
        j = partition!(v, lo, hi, o)
        if j-lo < hi-j
            # recurse on the smaller chunk
            # this is necessary to preserve O(log(n))
            # stack space in the worst case (rather than O(n))
            lo < (j-1) && _quicksort!(v, lo, j-1, a, o)
            lo = j+1
        else
            j+1 < hi && _quicksort!(v, j+1, hi, a, o)
            hi = j-1
        end
    end
    return v
end

#@ base/sort.jl:2479-2480
sort!(v::AbstractVector{T}, lo::Integer, hi::Integer, a::MergeSortAlg, o::Ordering, t0::Vector{T}) where T =
    invoke(sort!, Tuple{typeof.((v, lo, hi, a, o))..., AbstractVector{T}}, v, lo, hi, a, o, t0) # For disambiguation

#@ base/sort.jl:2481-2485
function sort!(v::AbstractVector{T}, lo::Integer, hi::Integer, a::MergeSortAlg, o::Ordering,
        t0::Union{AbstractVector{T}, Nothing}=nothing) where T
    checkbounds(v, lo:hi)
    _mergesort!(v, lo, hi, a, o, t0)
end

#@ base/sort.jl:2487-2530
function _mergesort!(v::AbstractVector{T}, lo::Integer, hi::Integer, a::MergeSortAlg, o::Ordering,
        t0::Union{AbstractVector{T}, Nothing}) where T
    @inbounds if lo < hi
        if hi-lo <= SMALL_THRESHOLD
            _sort!(v, SMALL_ALGORITHM, o, (; lo, hi, scratch=nothing))
            return v
        end

        m = midpoint(lo, hi)

        t = t0 === nothing ? similar(v, m-lo+1) : t0
        length(t) < m-lo+1 && resize!(t, m-lo+1)
        Base.require_one_based_indexing(t)

        _mergesort!(v, lo,  m,  a, o, t)
        _mergesort!(v, m+1, hi, a, o, t)

        i, j = 1, lo
        while j <= m
            t[i] = v[j]
            i += 1
            j += 1
        end

        i, k = 1, lo
        while k < j <= hi
            if lt(o, v[j], t[i])
                v[k] = v[j]
                j += 1
            else
                v[k] = t[i]
                i += 1
            end
            k += 1
        end
        while k < j
            v[k] = t[i]
            k += 1
            i += 1
        end
    end

    return v
end

#@ base/sort.jl:2532-2536
function sort!(v::AbstractVector, lo::Integer, hi::Integer, a::PartialQuickSort,
               o::Ordering)
    checkbounds(v, lo:hi)
    _partialquicksort!(v, lo, hi, a, o)
end

#@ base/sort.jl:2538-2565
function _partialquicksort!(v::AbstractVector, lo::Integer, hi::Integer, a::PartialQuickSort,
                            o::Ordering)
    @inbounds while lo < hi
        if hi-lo <= SMALL_THRESHOLD
            _sort!(v, SMALL_ALGORITHM, o, (; lo, hi, scratch=nothing))
            return v
        end
        j = partition!(v, lo, hi, o)

        if j <= min(first(a.k), last(a.k))
            lo = j+1
        elseif j >= max(first(a.k), last(a.k))
            hi = j-1
        else
            # recurse on the smaller chunk
            # this is necessary to preserve O(log(n))
            # stack space in the worst case (rather than O(n))
            if j-lo < hi-j
                lo < (j-1) && _partialquicksort!(v, lo, j-1, a, o)
                lo = j+1
            else
                hi > (j+1) && _partialquicksort!(v, j+1, hi, a, o)
                hi = j-1
            end
        end
    end
    return v
end

#@ base/sort.jl:2570-2570
sort!(v::AbstractVector, a::Algorithm, o::Ordering) = sort!(v, firstindex(v), lastindex(v), a, o)

#@ base/sort.jl:2571-2575
function sort!(v::AbstractVector, lo::Integer, hi::Integer, a::Algorithm, o::Ordering)
    checkbounds(v, lo:hi)
    _sort!(v, a, o, (; lo, hi, legacy_dispatch_entry=a))
    v
end

#@ base/sort.jl:2576-2576
sort!(v::AbstractVector, lo::Integer, hi::Integer, a::Algorithm, o::Ordering, _) = sort!(v, lo, hi, a, o)

#@ base/sort.jl:2577-2581
function sort!(v::AbstractVector, lo::Integer, hi::Integer, a::Algorithm, o::Ordering, scratch::Vector)
    checkbounds(v, lo:hi)
    _sort!(v, a, o, (; lo, hi, scratch, legacy_dispatch_entry=a))
    v
end
