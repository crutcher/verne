# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/array.jl:1307-1322
function _deleteat!(a::Vector, i::Integer, delta::Integer)
    i = Int(i)
    len = length(a)
    0 <= delta || throw(ArgumentError("_deleteat! requires delta >= 0"))
    1 <= i <= len || throw(BoundsError(a, i))
    delta <= len + 1 - i || throw(BoundsError(a, i + delta - 1))
    newa = a
    if 2*i + delta <= len
        unsafe_copyto!(newa, 1 + delta, a, 1, i - 1)
        _deletebeg!(a, delta)
    else
        unsafe_copyto!(newa, i, a, i + delta, len + 1 - delta - i)
        _deleteend!(a, delta)
    end
    return
end

#@ base/array.jl:1351-1351
function push! end

#@ base/array.jl:1353-1360
function push!(a::Vector{T}, item) where T
    @inline
    # convert first so we don't grow the array if the assignment won't work
    # and also to avoid a dynamic dispatch in the common case that
    # `item` is poorly-typed and `a` is well-typed
    item = item isa T ? item : convert(T, item)::T
    return _push!(a, item)
end

#@ base/array.jl:1361-1365
function _push!(a::Vector{T}, item::T) where T
    _growend!(a, 1)
    @_safeindex a[length(a)] = item
    return a
end

#@ base/array.jl:1368-1372
function push!(a::Vector{Any}, @nospecialize x)
    _growend!(a, 1)
    @_safeindex a[length(a)] = x
    return a
end

#@ base/array.jl:1373-1382
function push!(a::Vector{Any}, @nospecialize x...)
    @_terminates_locally_meta
    na = length(a)
    nx = length(x)
    _growend!(a, nx)
    @_safeindex for i = 1:nx
        a[na+i] = x[i]
    end
    return a
end

#@ base/array.jl:1420-1420
function append! end

#@ base/array.jl:1422-1428
function append!(a::Vector{T}, items::Union{AbstractVector{<:T},Tuple}) where T
    items isa Tuple && (items = map(x -> convert(T, x), items))
    n = Int(length(items))::Int
    _growend!(a, n)
    copyto!(a, length(a)-n+1, items, firstindex(items), n)
    return a
end

#@ base/array.jl:1430-1441
function append!(a::Vector{T}, x::AbstractVector{<:T}, y::AbstractVector{<:T}, items::AbstractVector{<:T}...) where T
    # take every length before growing `a`, since a collection may share memory with `a`
    items = (x, y, items...)
    ns = map(length, items)
    pos = length(a) + 1
    _growend!(a, sum(ns))
    for (v, n) in zip(items, ns)
        copyto!(a, pos, v, firstindex(v), n)
        pos += n
    end
    return a
end

#@ base/array.jl:1443-1443
append!(a::AbstractVector, iter) = _append!(a, IteratorSize(iter), iter)

#@ base/array.jl:1444-1444
push!(a::AbstractVector, iter...) = append!(a, iter)

#@ base/array.jl:1445-1445
append!(a::AbstractVector, iter...) = (foreach(v -> append!(a, v), iter); a)

#@ base/array.jl:1447-1454
function _append!(a::AbstractVector, ::Union{HasLength,HasShape}, iter)
    n = Int(length(iter))::Int
    sizehint!(a, length(a) + n; shrink=false)
    for item in iter
        push!(a, item)
    end
    a
end

#@ base/array.jl:1455-1460
function _append!(a::AbstractVector, ::IteratorSize, iter)
    for item in iter
        push!(a, item)
    end
    a
end

#@ base/array.jl:1491-1491
function prepend! end

#@ base/array.jl:1493-1506
function prepend!(a::Vector{T}, items::Union{AbstractVector{<:T},Tuple}) where T
    if items isa Tuple
        items = map(x -> convert(T, x), items)
    elseif items !== a
        # growing at the front moves the data of `a`, which a view of `a` would then misread
        items = unalias(a, items)
    end
    n = length(items)
    _growbeg!(a, n)
    # in case of aliasing, the _growbeg might have shifted our data, so copy
    # just the last n elements instead of all of them from the first
    copyto!(a, 1, items, lastindex(items)-n+1, n)
    return a
end

#@ base/array.jl:1508-1519
function prepend!(a::Vector{T}, x::AbstractVector{<:T}, y::AbstractVector{<:T}, items::AbstractVector{<:T}...) where T
    # growing at the front moves the data of `a`, so copy any collection that shares it first
    items = map(v -> unalias(a, v), (x, y, items...))
    ns = map(length, items)
    _growbeg!(a, sum(ns))
    pos = 1
    for (v, n) in zip(items, ns)
        copyto!(a, pos, v, firstindex(v), n)
        pos += n
    end
    return a
end

#@ base/array.jl:1521-1521
prepend!(a::AbstractVector, iter) = _prepend!(a, IteratorSize(iter), iter)

#@ base/array.jl:1522-1522
pushfirst!(a::AbstractVector, iter...) = prepend!(a, iter)

#@ base/array.jl:1523-1523
prepend!(a::AbstractVector, iter...) = (for v = reverse(iter); prepend!(a, v); end; return a)

#@ base/array.jl:1525-1537
function _prepend!(a::Vector, ::Union{HasLength,HasShape}, iter)
    @_terminates_locally_meta
    require_one_based_indexing(a)
    n = Int(length(iter))::Int
    sizehint!(a, length(a) + n; first=true, shrink=false)
    n = 0
    for item in iter
        n += 1
        pushfirst!(a, item)
    end
    reverse!(a, 1, n)
    a
end

#@ base/array.jl:1538-1546
function _prepend!(a::Vector, ::IteratorSize, iter)
    n = 0
    for item in iter
        n += 1
        pushfirst!(a, item)
    end
    reverse!(a, 1, n)
    a
end

#@ base/array.jl:1585-1600
function resize!(a::Vector, nl_::Integer; first::Bool=false)
    nl = Int(nl_)::Int
    l = length(a)
    if nl > l
        # Since l is positive, if nl > l, both are positive, and so nl-l is also
        # positive. But the compiler does not know that, so we mask out top bit.
        # This allows the compiler to skip the check
        first ? _growbeg!(a, (nl-l) & typemax(Int)) : _growend!(a, (nl-l) & typemax(Int))
    elseif nl != l
        if nl < 0
            _throw_argerror("new length must be ≥ 0")
        end
        first ? _deletebeg!(a, l-nl) : _deleteend!(a, l-nl)
    end
    return a
end

#@ base/array.jl:1636-1636
function sizehint! end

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
