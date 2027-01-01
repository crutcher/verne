# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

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

#@ base/array.jl:2866-2877
function findall(A::AbstractArray{Bool})
    n = count(A)
    I = Vector{eltype(keys(A))}(undef, n)
    cnt = 1
    for (i,a) in pairs(A)
        if a
            I[cnt] = i
            cnt += 1
        end
    end
    I
end

#@ base/array.jl:2879-2879
findall(x::Bool) = x ? [1] : Vector{Int}()

#@ base/array.jl:2880-2880
findall(testf::Function, x::Number) = testf(x) ? [1] : Vector{Int}()

#@ base/array.jl:2915-2924
function indexin(a, b::AbstractArray)
    inds = keys(b)
    bdict = Dict{eltype(b),eltype(inds)}()
    for (val, ind) in zip(b, inds)
        get!(bdict, val, ind)
    end
    return Union{eltype(inds), Nothing}[
        get(bdict, i, nothing) for i in a
    ]
end

#@ base/array.jl:2993-3002
function indcopy(sz::Dims, I::Vector)
    n = length(I)
    s = sz[n]
    for i = n+1:length(sz)
        s *= sz[i]
    end
    dst = eltype(I)[_findin(I[i], i < n ? (1:sz[i]) : (1:s)) for i = 1:n]
    src = eltype(I)[I[i][_findin(I[i], i < n ? (1:sz[i]) : (1:s))] for i = 1:n]
    dst, src
end

#@ base/array.jl:3043-3053
function filter(f, a::Array{T, N}) where {T, N}
    j = 1
    b = Vector{T}(undef, length(a))
    for ai in a
        @inbounds b[j] = ai
        j = ifelse(f(ai)::Bool, j+1, j)
    end
    resize!(b, j-1)
    sizehint!(b, length(b))
    b
end

#@ base/array.jl:3055-3070
function filter(f, a::AbstractArray)
    (IndexStyle(a) != IndexLinear()) && return a[map!(x -> f(x)::Bool, similar(a, Bool), a)]

    j = 1
    idxs = Vector{Int}(undef, length(a))
    for idx in eachindex(a)
        @inbounds idxs[j] = idx
        ai = @inbounds a[idx]
        j = ifelse(f(ai)::Bool, j+1, j)
    end
    resize!(idxs, j-1)
    res = a[idxs]
    empty!(idxs)
    sizehint!(idxs, 0)
    return res
end

#@ base/array.jl:3089-3103
function filter!(f, a::AbstractVector)
    j = firstindex(a)
    for ai in a
        @inbounds a[j] = ai
        j = ifelse(f(ai)::Bool, nextind(a, j), j)
    end
    j > lastindex(a) && return a
    if a isa Vector
        resize!(a, j-1)
        sizehint!(a, j-1)
    else
        deleteat!(a, j:lastindex(a))
    end
    return a
end

#@ base/array.jl:3128-3130
function filter(f)
    Fix1(filter, f)
end

#@ base/array.jl:3157-3157
keepat!(a::Vector, inds) = _keepat!(a, inds)

#@ base/array.jl:3182-3182
keepat!(a::Vector, m::AbstractVector{Bool}) = _keepat!(a, m)

#@ base/array.jl:3187-3195
_unique_filter!(pred::P, update!::U, state) where {P,U} = function (x)
    # P, U force specialization
    if pred(x, state)
        update!(state, x)
        true
    else
        false
    end
end

#@ base/array.jl:3197-3197
_grow_filter!(seen) = _unique_filter!(∉, push!, seen)

#@ base/array.jl:3198-3198
_shrink_filter!(keep) = _unique_filter!(∈, pop!, keep)

#@ base/array.jl:3200-3206
function _grow!(pred!, v::AbstractVector, itrs)
    filter!(pred!, v) # uniquify v
    for itr in itrs
        mapfilter(pred!, push!, itr, v)
    end
    return v
end

#@ base/array.jl:3208-3209
union!(v::AbstractVector{T}, itrs...) where {T} =
    _grow!(_grow_filter!(sizehint!(Set{T}(), length(v))), v, itrs)

#@ base/array.jl:3211-3212
symdiff!(v::AbstractVector{T}, itrs...) where {T} =
    _grow!(_shrink_filter!(symdiff!(Set{T}(), v, itrs...)), v, itrs)

#@ base/array.jl:3214-3219
function _shrink!(shrinker!::F, v::AbstractVector, itrs) where F
    seen = Set{eltype(v)}()
    filter!(_grow_filter!(seen), v)
    shrinker!(seen, itrs...)
    filter!(in(seen), v)
end

#@ base/array.jl:3221-3221
intersect!(v::AbstractVector, itrs...) = _shrink!(intersect!, v, itrs)

#@ base/array.jl:3222-3222
setdiff!(  v::AbstractVector, itrs...) = _shrink!(setdiff!, v, itrs)

#@ base/array.jl:3224-3224
vectorfilter(T::Type, f, v) = T[x for x in v if f(x)]

#@ base/array.jl:3226-3230
function intersect(itr, itrs...)
    T = promote_eltype(itr, itrs...)
    keep = intersect!(Set{T}(itr), itrs...)
    vectorfilter(T, _shrink_filter!(keep), itr)
end

#@ base/array.jl:3232-3236
function setdiff(itr, itrs...)
    T = eltype(itr)
    keep = setdiff!(Set{T}(itr), itrs...)
    vectorfilter(T, _shrink_filter!(keep), itr)
end

#@ base/array.jl:3238-3243
function intersect(v::AbstractVector, r::AbstractRange)
    T = promote_eltype(v, r)
    common = Iterators.filter(in(r), v)
    seen = Set{T}(common)
    return vectorfilter(T, _shrink_filter!(seen), common)
end

#@ base/array.jl:3244-3244
intersect(r::AbstractRange, v::AbstractVector) = intersect(v, r)

#@ base/array.jl:3247-3253
@propagate_inbounds function getindex(v::AbstractRange, i::Integer)
    if i isa Bool # Not via dispatch to avoid ambiguities
        throw(ArgumentError("invalid index: $i of type Bool"))
    else
        _getindex(v, i)
    end
end

#@ base/array.jl:3261-3261
function wrap end

#@ base/array.jl:3264-3270
function _wrap(ref::MemoryRef{T}, dims::NTuple{N, Int}) where {T, N}
    mem = ref.mem
    mem_len = length(mem) + 1 - memoryrefoffset(ref)
    len = Core.checked_dims(dims...)
    @boundscheck mem_len >= len || invalid_wrap_err(mem_len, dims, len)
    return ref
end

#@ base/array.jl:3272-3275
@noinline invalid_wrap_err(len, dims, proddims) = throw(DimensionMismatch(LazyString(
    "Attempted to wrap a MemoryRef of length ", len, " with an Array of size dims=", dims,
    " which is invalid because prod(dims) = ", proddims, " > ", len,
    " so that the array would have more elements than the underlying memory can store.")))

#@ base/array.jl:3277-3281
@eval @propagate_inbounds function wrap(::Type{Array}, m::MemoryRef{T}, dims::NTuple{N, Integer}) where {T, N}
    dims = convert(Dims, dims)
    ref = _wrap(m, dims)
    $(Expr(:new, :(Array{T, N}), :ref, :dims))
end
