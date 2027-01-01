# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/array.jl:1892-1899
function _insert!(a::Vector{T}, i::Integer, item::T) where T
    @_noub_meta
    # Throw convert error before changing the shape of the array
    _growat!(a, i, 1)
    # :noub, because _growat! already did bound check
    @inbounds a[i] = item
    return a
end

#@ base/array.jl:1920-1924
function deleteat!(a::Vector, i::Integer)
    i isa Bool && depwarn("passing Bool as an index is deprecated", :deleteat!)
    _deleteat!(a, i, 1)
    return a
end

#@ base/array.jl:1926-1935
function deleteat!(a::Vector, r::AbstractUnitRange{<:Integer})
    if eltype(r) === Bool
        return invoke(deleteat!, Tuple{Vector, AbstractVector{Bool}}, a, r)
    else
        f = first(r)
        f isa Bool && depwarn("passing Bool as an index is deprecated", :deleteat!)
        isempty(r) || _deleteat!(a, f, length(r))
        return a
    end
end

#@ base/array.jl:1966-1966
deleteat!(a::Vector, inds) = _deleteat!(a, inds)

#@ base/array.jl:1967-1967
deleteat!(a::Vector, inds::AbstractVector) = _deleteat!(a, to_indices(a, (inds,))[1])

#@ base/array.jl:1969-1969
struct Nowhere; end

#@ base/array.jl:1970-1970
push!(::Nowhere, _) = nothing

#@ base/array.jl:1971-1971
_growend!(::Nowhere, _) = nothing

#@ base/array.jl:1973-1980
function _push_deleted!(dltd, a::Vector, ind)
    @_propagate_inbounds_meta
    if isassigned(a, ind)
        push!(dltd, a[ind])
    else
        _growend!(dltd, 1)
    end
end

#@ base/array.jl:1982-1989
function _copy_item!(a::Vector, p, q)
    @_propagate_inbounds_meta
    if isassigned(a, q)
        a[p] = a[q]
    else
        unsetindex!(a, p)
    end
end

#@ base/array.jl:1991-2023
function _deleteat!(a::Vector, inds, dltd=Nowhere())
    n = length(a)
    y = iterate(inds)
    y === nothing && return a
    (p, s) = y
    checkbounds(a, p)
    @inbounds _push_deleted!(dltd, a, p)
    q = p+1
    while true
        y = iterate(inds, s)
        y === nothing && break
        (i,s) = y
        if !(q <= i <= n)
            if i < q
                _throw_argerror("indices must be unique and sorted")
            else
                throw(BoundsError())
            end
        end
        while q < i
            @inbounds _copy_item!(a, p, q)
            p += 1; q += 1
        end
        @inbounds _push_deleted!(dltd, a, i)
        q = i+1
    end
    while q <= n
        @inbounds _copy_item!(a, p, q)
        p += 1; q += 1
    end
    _deleteend!(a, n-p+1)
    return a
end

#@ base/array.jl:2026-2036
function deleteat!(a::Vector, inds::AbstractVector{Bool})
    n = length(a)
    length(inds) == n || throw(BoundsError(a, inds))
    p = 1
    for (q, i) in enumerate(inds)
        @inbounds _copy_item!(a, p, q)
        p += !i
    end
    _deleteend!(a, n-p+1)
    return a
end

#@ base/array.jl:2038-2038
const _default_splice = []

#@ base/array.jl:2091-2107
function splice!(a::Vector, i::Integer, ins=_default_splice)
    v = a[i]
    m = length(ins)
    if m == 0
        _deleteat!(a, i, 1)
    elseif m == 1
        a[i] = only(ins)
    else
        _growat!(a, i, m-1)
        k = 1
        for x in ins
            a[i+k-1] = x
            k += 1
        end
    end
    return v
end

#@ base/array.jl:2146-2172
function splice!(a::Vector, r::AbstractUnitRange{<:Integer}, ins=_default_splice)
    v = a[r]
    m = length(ins)
    if m == 0
        deleteat!(a, r)
        return v
    end

    n = length(a)
    f = first(r)
    l = last(r)
    d = length(r)

    if m < d
        delta = d - m
        _deleteat!(a, (f - 1 < n - l) ? f : (l - delta + 1), delta)
    elseif m > d
        _growat!(a, (f - 1 < n - l) ? f : (l + 1), m - d)
    end

    k = 1
    for x in ins
        a[f+k-1] = x
        k += 1
    end
    return v
end

#@ base/array.jl:2174-2174
splice!(a::Vector, inds) = (dltds = eltype(a)[]; _deleteat!(a, inds, dltds); dltds)

#@ base/array.jl:2176-2179
function empty!(a::Vector)
    _deleteend!(a, length(a))
    return a
end

#@ base/array.jl:2182-2193 signature
function cmp(a::Array{UInt8,1}, b::Array{UInt8,1})
    Core._unheld_body()
end

#@ base/array.jl:2274-2287
function reverse(A::AbstractVector, start::Integer, stop::Integer=lastindex(A))
    s, n = Int(start), Int(stop)
    B = similar(A)
    for i = firstindex(A):s-1
        B[i] = A[i]
    end
    for i = s:n
        B[i] = A[n+s-i]
    end
    for i = n+1:lastindex(A)
        B[i] = A[i]
    end
    return B
end

#@ base/array.jl:2290-2300 made 2293
_reverse(A::AbstractVector, ::Colon) = reverse(A, firstindex(A), lastindex(A))

#@ base/array.jl:2290-2300 made 2294
_reverse(A::AbstractVector, dim::Tuple{Integer}) = _reverse(A, first(dim))

#@ base/array.jl:2290-2300 made 2295
function _reverse(A::AbstractVector, dim::Integer)
    dim == 1 || _throw_argerror(LazyString("invalid dimension ", dim, " ≠ 1"))
    return _reverse(A, :)
end

#@ base/array.jl:2290-2300 made 2293
_reverse!(A::AbstractVector, ::Colon) = reverse!(A, firstindex(A), lastindex(A))

#@ base/array.jl:2290-2300 made 2294
_reverse!(A::AbstractVector, dim::Tuple{Integer}) = _reverse!(A, first(dim))

#@ base/array.jl:2290-2300 made 2295
function _reverse!(A::AbstractVector, dim::Integer)
    dim == 1 || _throw_argerror(LazyString("invalid dimension ", dim, " ≠ 1"))
    return _reverse!(A, :)
end

#@ base/array.jl:2302-2305
function reverseind(a::AbstractVector, i::Integer)
    li = LinearIndices(a)
    first(li) + last(li) - i
end

#@ base/array.jl:2309-2309
midpoint(lo::T, hi::T) where T<:Integer = lo +% ((hi -% lo) >>> 0x01)

#@ base/array.jl:2310-2310
midpoint(lo::Integer, hi::Integer) = midpoint(promote(lo, hi)...)

#@ base/array.jl:2338-2354
function reverse!(v::AbstractVector, start::Integer, stop::Integer=lastindex(v))
    s, n = Int(start), Int(stop)
    if n > s # non-empty and non-trivial
        liv = LinearIndices(v)
        if !(first(liv) ≤ s ≤ last(liv))
            throw(BoundsError(v, s))
        elseif !(first(liv) ≤ n ≤ last(liv))
            throw(BoundsError(v, n))
        end
        r = n
        @inbounds for i in s:midpoint(s, n-1)
            v[i], v[r] = v[r], v[i]
            r -= 1
        end
    end
    return v
end

#@ base/array.jl:2358-2358
vcat() = Vector{Any}()

#@ base/array.jl:2359-2359
hcat() = Vector{Any}()

#@ base/array.jl:2361-2369
function hcat(V::Vector{T}...) where T
    height = length(V[1])
    for j = 2:length(V)
        if length(V[j]) != height
            throw(DimensionMismatch("vectors must have same lengths"))
        end
    end
    return [ V[j][i]::T for i=1:length(V[1]), j=1:length(V) ]
end

#@ base/array.jl:2370-2370
hcat(A::Vector...) = cat(A...; dims=Val(2)) # more special than SparseArrays's hcat

#@ base/array.jl:2372-2386
function vcat(arrays::Vector{T}...) where T
    n = 0
    for a in arrays
        n += length(a)
    end
    arr = Vector{T}(undef, n)
    nd = 1
    for a in arrays
        na = length(a)
        @assert nd + na <= 1 + length(arr) "Concurrent modification of arrays?"
        unsafe_copyto!(arr, nd, a, 1, na)
        nd += na
    end
    return arr
end

#@ base/array.jl:2387-2387
vcat(A::Vector...) = cat(A...; dims=Val(1)) # more special than SparseArrays's vcat

#@ base/array.jl:2389-2389
_cat(n::Integer, x::Integer...) = reshape([x...], (ntuple(Returns(1), n-1)..., length(x)))

#@ base/array.jl:2425-2425
findnext(A, start) = findnext(identity, A, start)

#@ base/array.jl:2462-2462
findfirst(A) = findfirst(identity, A)

#@ base/array.jl:2465-2465
findfirst(A::AbstractArray) = findnext(A, first(keys(A)))

#@ base/array.jl:2496-2507
function findnext(testf::Function, A, start)
    i = oftype(first(keys(A)), start)
    l = last(keys(A))
    i > l && return nothing
    while true
        testf(A[i]) && return i
        i == l && break
        # nextind(A, l) can throw/overflow
        i = nextind(A, i)
    end
    return nothing
end

#@ base/array.jl:2544-2549
function findfirst(testf::Function, A)
    for (i, a) in pairs(A)
        testf(a) && return i
    end
    return nothing
end

#@ base/array.jl:2552-2553
findfirst(testf::Function, A::Union{AbstractArray, AbstractString}) =
    findnext(testf, A, first(keys(A)))

#@ base/array.jl:2558-2558
findfirst(::typeof(iszero), ::OneTo) = nothing

#@ base/array.jl:2559-2559
findfirst(::typeof(isone), r::OneTo) = isempty(r) ? nothing : oneunit(keytype(r))

#@ base/array.jl:2577-2577
findfirst(::typeof(iszero), r::AbstractRange) = findfirst(==(zero(first(r))), r)

#@ base/array.jl:2578-2578
findfirst(::typeof(isone), r::AbstractRange) = findfirst(==(one(first(r))), r)

#@ base/array.jl:2614-2614
findprev(A, start) = findprev(identity, A, start)

#@ base/array.jl:2652-2652
findlast(A) = findlast(identity, A)

#@ base/array.jl:2655-2655
findlast(A::AbstractArray) = findprev(A, last(keys(A)))

#@ base/array.jl:2694-2705
function findprev(testf::Function, A, start)
    f = first(keys(A))
    i = oftype(f, start)
    i < f && return nothing
    while true
        testf(A[i]) && return i
        i == f && break
        # prevind(A, f) can throw/underflow
        i = prevind(A, i)
    end
    return nothing
end

#@ base/array.jl:2739-2744
function findlast(testf::Function, A)
    for (i, a) in Iterators.reverse(pairs(A))
        testf(a) && return i
    end
    return nothing
end

#@ base/array.jl:2747-2748
findlast(testf::Function, A::Union{AbstractArray, AbstractString}) =
    findprev(testf, A, last(keys(A)))

#@ base/array.jl:2812-2815 signature
function findall(testf::Function, A)
    Core._unheld_body()
end

#@ base/array.jl:2819-2819
findall(testf::F, A::AbstractArray) where {F<:Function} = findall(testf.(A))

#@ base/array.jl:2861-2863
function findall(A)
    collect(first(p) for p in pairs(A) if last(p))
end
