# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/array.jl:1638-1669
function sizehint!(a::Vector, sz::Integer; first::Bool=false, shrink::Bool=true)
    len = length(a)
    ref = a.ref
    mem = ref.mem
    memlen = length(mem)
    sz = max(Int(sz), len)
    inc = sz - len
    if sz <= memlen
        # if we don't save at least 1/8th memlen then its not worth it to shrink
        if !shrink || memlen - sz <= div(memlen, 8)
            return a
        end
        newmem = array_new_memory(mem, sz)
        if first && len != 0
            newref = memoryref(newmem, inc + 1)
        else
            newref = memoryref(newmem)
        end
        unsafe_copyto!(newref, ref, len)
        setfield!(a, :ref, newref)
    elseif first
        _growbeg!(a, inc)
        newref = getfield(a, :ref)
        newref = memoryref(newref, inc + 1)
        setfield!(a, :size, (len,)) # undo the size change from _growbeg!
        setfield!(a, :ref, newref) # undo the offset change from _growbeg!
    else # last
        _growend!(a, inc)
        setfield!(a, :size, (len,)) # undo the size change from _growend!
    end
    a
end

#@ base/array.jl:1721-1728
function pop!(a::Vector)
    if isempty(a)
        _throw_argerror("array must be non-empty")
    end
    item = a[end]
    _deleteend!(a, 1)
    return item
end

#@ base/array.jl:1762-1767
function popat!(a::Vector, i::Integer)
    @_propagate_inbounds_meta
    x = a[i]
    _deleteat!(a, i, 1)
    x
end

#@ base/array.jl:1769-1777
function popat!(a::Vector, i::Integer, default)
    if 1 <= i <= length(a)
        x = @inbounds a[i]
        _deleteat!(a, i, 1)
        x
    else
        default
    end
end

#@ base/array.jl:1798-1802
function pushfirst!(a::Vector{T}, item) where T
    @inline
    item = item isa T ? item : convert(T, item)::T
    return _pushfirst!(a, item)
end

#@ base/array.jl:1803-1807
function _pushfirst!(a::Vector{T}, item::T) where T
    _growbeg!(a, 1)
    @_safeindex a[1] = item
    return a
end

#@ base/array.jl:1810-1814
function pushfirst!(a::Vector{Any}, @nospecialize x)
    _growbeg!(a, 1)
    @_safeindex a[1] = x
    return a
end

#@ base/array.jl:1815-1823
function pushfirst!(a::Vector{Any}, @nospecialize x...)
    @_terminates_locally_meta
    nx = length(x)
    _growbeg!(a, nx)
    @_safeindex for i = 1:nx
        a[i] = x[i]
    end
    return a
end

#@ base/array.jl:1857-1864
function popfirst!(a::Vector)
    if isempty(a)
        _throw_argerror("array must be non-empty")
    end
    item = a[1]
    _deletebeg!(a, 1)
    return item
end

#@ base/array.jl:1887-1891
function insert!(a::Vector{T}, i::Integer, item) where T
    @_propagate_inbounds_meta
    item = item isa T ? item : convert(T, item)::T
    return _insert!(a, i, item)
end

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
    n = min(length(a), length(b))
    i = 0
    while i !== n
        i = i + 1
        a[i] === b[i] || return a[i] < b[i] ? -1 : +1
    end
    return cmp(length(a), length(b))
end

#@ base/array.jl:2195-2195
const BitIntegerArray{N} = Union{map(T->Array{T,N}, BitInteger_types)...} where N

#@ base/array.jl:2197-2212 signature
function ==(a::Arr, b::Arr) where {Arr <: BitIntegerArray}
    size(a) == size(b) || return false
    length(a) === length(b) || return false
    i = 0
    while i !== length(a)
        i = i + 1
        a[i] === b[i] || return false
    end
    return true
end

#@ base/array.jl:2214-2231 signature
function ==(a::Arr, b::Arr) where Arr <: BitIntegerArray{1}
    length(a) === length(b) || return false
    i = 0
    while i !== length(a)
        i = i + 1
        a[i] === b[i] || return false
    end
    return true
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
