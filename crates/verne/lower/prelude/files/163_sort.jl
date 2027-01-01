# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/sort.jl:790-793
struct Small{N, T <: Algorithm, U <: Algorithm} <: Algorithm
    small::T
    big::U
end

#@ base/sort.jl:794-794
Small{N}(small, big) where N = Small{N, typeof(small), typeof(big)}(small, big)

#@ base/sort.jl:795-795
Small{N}(big) where N = Small{N}(SMALL_ALGORITHM, big)

#@ base/sort.jl:796-803 signature
function _sort!(v::AbstractVector, a::Small{N}, o::Ordering, kw) where N
    Core._unheld_body()
end

#@ base/sort.jl:806-806
struct InsertionSortAlg <: Algorithm end

#@ base/sort.jl:823-823
const InsertionSort = InsertionSortAlg()

#@ base/sort.jl:834-834
const SMALL_ALGORITHM = InsertionSortAlg()

#@ base/sort.jl:836-853 signature
function _sort!(v::AbstractVector, ::InsertionSortAlg, o::Ordering, kw)
    Core._unheld_body()
end

#@ base/sort.jl:862-864
struct CheckSorted{T <: Algorithm} <: Algorithm
    next::T
end

#@ base/sort.jl:865-880 signature
function _sort!(v::AbstractVector, a::CheckSorted, o::Ordering, kw)
    Core._unheld_body()
end

#@ base/sort.jl:891-893
struct ComputeExtrema{T <: Algorithm} <: Algorithm
    next::T
end

#@ base/sort.jl:894-906 signature
function _sort!(v::AbstractVector, a::ComputeExtrema, o::Ordering, kw)
    Core._unheld_body()
end

#@ base/sort.jl:919-922
struct ConsiderCountingSort{T <: Algorithm, U <: Algorithm} <: Algorithm
    counting::T
    next::U
end

#@ base/sort.jl:923-923
ConsiderCountingSort(next) = ConsiderCountingSort(CountingSort(), next)

#@ base/sort.jl:924-933 signature
function _sort!(v::AbstractVector{<:Integer}, a::ConsiderCountingSort, o::DirectOrdering, kw)
    Core._unheld_body()
end

#@ base/sort.jl:934-934
_sort!(v::AbstractVector, a::ConsiderCountingSort, o::Ordering, kw) = _sort!(v, a.next, o, kw)

#@ base/sort.jl:946-946
struct CountingSort <: Algorithm end

#@ base/sort.jl:947-947
maybe_reverse(o::ForwardOrdering, x) = x

#@ base/sort.jl:948-948
maybe_reverse(o::ReverseOrdering, x) = reverse(x)

#@ base/sort.jl:949-970 signature
function _sort!(v::AbstractVector{<:Integer}, ::CountingSort, o::DirectOrdering, kw)
    Core._unheld_body()
end

#@ base/sort.jl:979-982
struct ConsiderRadixSort{T <: Algorithm, U <: Algorithm} <: Algorithm
    radix::T
    next::U
end

#@ base/sort.jl:983-983
ConsiderRadixSort(next) = ConsiderRadixSort(RadixSort(), next)

#@ base/sort.jl:984-993 signature
function _sort!(v::AbstractVector, a::ConsiderRadixSort, o::DirectOrdering, kw)
    Core._unheld_body()
end

#@ base/sort.jl:1017-1017
struct RadixSort <: Algorithm end

#@ base/sort.jl:1018-1048 signature
function _sort!(v::AbstractVector, a::RadixSort, o::DirectOrdering, kw)
    Core._unheld_body()
end

#@ base/sort.jl:1075-1079
struct ScratchQuickSort{L<:Union{Integer,Missing}, H<:Union{Integer,Missing}, T<:Algorithm} <: Algorithm
    lo::L
    hi::H
    next::T
end

#@ base/sort.jl:1080-1080
ScratchQuickSort(next::Algorithm=SMALL_ALGORITHM) = ScratchQuickSort(missing, missing, next)

#@ base/sort.jl:1081-1081
ScratchQuickSort(lo::Union{Integer, Missing}, hi::Union{Integer, Missing}) = ScratchQuickSort(lo, hi, SMALL_ALGORITHM)

#@ base/sort.jl:1082-1082
ScratchQuickSort(lo::Union{Integer, Missing}, next::Algorithm=SMALL_ALGORITHM) = ScratchQuickSort(lo, lo, next)

#@ base/sort.jl:1083-1083
ScratchQuickSort(r::OrdinalRange, next::Algorithm=SMALL_ALGORITHM) = ScratchQuickSort(minmax(first(r), last(r))..., next)

#@ base/sort.jl:1089-1120
function partition!(t::AbstractVector, lo::Integer, hi::Integer, offset::Integer, o::Ordering,
        v::AbstractVector, rev::Bool, pivot_dest::AbstractVector, pivot_index_offset::Integer)
    # Ideally we would use `pivot_index = rand(lo:hi)`, but that requires Random.jl
    # and would mutate the global RNG in sorting.
    pivot_index = mod(hash(lo), lo:hi)
    @inbounds begin
        pivot = v[pivot_index]
        while lo < pivot_index
            x = v[lo]
            fx = rev ? !lt(o, x, pivot) : lt(o, pivot, x)
            t[(fx ? hi : lo) - offset] = x
            offset += fx
            lo += 1
        end
        while lo < hi
            x = v[lo+1]
            fx = rev ? lt(o, pivot, x) : !lt(o, x, pivot)
            t[(fx ? hi : lo) - offset] = x
            offset += fx
            lo += 1
        end
        pivot_index = lo-offset + pivot_index_offset
        pivot_dest[pivot_index] = pivot
    end

    # t_pivot_index = lo-offset (i.e. without pivot_index_offset)
    # t[t_pivot_index] is whatever it was before unless t is the pivot_dest
    # t[<t_pivot_index] <* pivot, stable
    # t[>t_pivot_index] >* pivot, reverse stable

    pivot_index
end

#@ base/sort.jl:1122-1165 signature
function _sort!(v::AbstractVector, a::ScratchQuickSort, o::Ordering, kw;
                t=nothing, offset=nothing, swap=false, rev=false)
    Core._unheld_body()
end

#@ base/sort.jl:1219-1222
struct BracketedSort{T, F} <: Algorithm
    target::T
    get_next::F
end

#@ base/sort.jl:1225-1225
BracketedSort(k) = BracketedSort(k, k -> InitialOptimizations(ScratchQuickSort(k)))

#@ base/sort.jl:1227-1247
function bracket_kernel!(v::AbstractVector, lo, hi, lo_signpost, hi_signpost, o)
    i = 0
    count_below = 0
    checkbounds(v, lo:hi)
    for j in lo:hi
        x = @inbounds v[j]
        a = lo_signpost !== nothing && lt(o, x, lo_signpost)
        b = hi_signpost === nothing || !lt(o, hi_signpost, x)
        count_below += a
        # if a != b # This branch is almost never taken, so making it branchless is bad.
        #     @inbounds v[i], v[j] = v[j], v[i]
        #     i += 1
        # end
        c = a != b # JK, this is faster.
        k = i * c + j
        # Invariant: @assert firstindex(v) ≤ lo ≤ i + j ≤ k ≤ j ≤ hi ≤ lastindex(v)
        @inbounds v[j], v[k] = v[k], v[j]
        i += c - 1
    end
    count_below, i+hi
end

#@ base/sort.jl:1249-1263
function move!(v, target, source)
    # This function never dominates runtime—only add `@inbounds` if you can demonstrate a
    # performance improvement. And if you do, also double check behavior when `target`
    # is out of bounds.
    @assert length(target) == length(source) "length mismatch"
    if length(target) == 1 || isdisjoint(target, source)
        for (i, j) in zip(target, source)
            v[i], v[j] = v[j], v[i]
        end
    else
        @assert minimum(source) <= minimum(target) "range mismatch"
        reverse!(v, minimum(source), maximum(target))
        reverse!(v, minimum(target), maximum(target))
    end
end

#@ base/sort.jl:1265-1354 signature
function _sort!(v::AbstractVector, a::BracketedSort, o::Ordering, kw)
    Core._unheld_body()
end

#@ base/sort.jl:1366-1368
struct StableCheckSorted{T<:Algorithm} <: Algorithm
    next::T
end

#@ base/sort.jl:1369-1380 signature
function _sort!(v::AbstractVector, a::StableCheckSorted, o::Ordering, kw)
    Core._unheld_body()
end

#@ base/sort.jl:1385-1402
function radix_sort!(v::AbstractVector{U}, lo::Integer, hi::Integer, bits::Unsigned,
                     t::AbstractVector{U}, offset::Integer,
                     chunk_size=radix_chunk_size_heuristic(lo, hi, bits)) where U <: Unsigned
    # bits is unsigned for performance reasons.
    counts = Vector{Int}(undef, 1 << chunk_size + 1) # TODO use scratch for this

    shift = 0
    while true
        @noinline radix_sort_pass!(t, lo, hi, offset, counts, v, shift, chunk_size)
        # the latest data resides in t
        shift += chunk_size
        shift < bits || return false
        @noinline radix_sort_pass!(v, lo+offset, hi+offset, -offset, counts, t, shift, chunk_size)
        # the latest data resides in v
        shift += chunk_size
        shift < bits || return true
    end
end

#@ base/sort.jl:1403-1430
function radix_sort_pass!(t, lo, hi, offset, counts, v, shift, chunk_size)
    mask = UInt(1) << chunk_size - 1  # mask is defined in pass so that the compiler
    @inbounds begin                   #  ↳ knows it's shape
        # counts[2:mask+2] will store the number of elements that fall into each bucket.
        # if chunk_size = 8, counts[2] is bucket 0x00 and counts[257] is bucket 0xff.
        counts .= 0
        for k in lo:hi
            x = v[k]                  # lookup the element
            i = (x >> shift)&mask + 2 # compute its bucket's index for this pass
            counts[i] += 1            # increment that bucket's count
        end

        counts[1] = lo + offset       # set target index for the first bucket
        cumsum!(counts, counts)       # set target indices for subsequent buckets
        # counts[1:mask+1] now stores indices where the first member of each bucket
        # belongs, not the number of elements in each bucket. We will put the first element
        # of bucket 0x00 in t[counts[1]], the next element of bucket 0x00 in t[counts[1]+1],
        # and the last element of bucket 0x00 in t[counts[2]-1].

        for k in lo:hi
            x = v[k]                  # lookup the element
            i = (x >> shift)&mask + 1 # compute its bucket's index for this pass
            j = counts[i]             # lookup the target index
            t[j] = x                  # put the element where it belongs
            counts[i] = j + 1         # increment the target index for the next
        end                           #  ↳ element in this bucket
    end
end
