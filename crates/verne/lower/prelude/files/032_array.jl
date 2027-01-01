# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/array.jl:1116-1149
function _growbeg_internal!(a::Vector, delta::Int, len::Int)
    @_terminates_locally_meta
    ref = a.ref
    mem = ref.mem
    offset = memoryrefoffset(ref)
    newlen = checked_add(len, delta)
    memlen = length(mem)
    if offset < 1 || offset - 1 > memlen || len > memlen - (offset - 1)
        throw(ConcurrencyViolationError("Vector has invalid state. Don't modify internal fields incorrectly, or resize without correct locks"))
    end
    # since we will allocate the array in the middle of the memory we need at least 2*delta extra space
    # the +1 is because I didn't want to have an off by 1 error.
    newmemlen = max(overallocation(len), checked_add(len, checked_mul(2, delta), 1))
    newoffset = div(newmemlen - newlen, 2) + 1
    # If there is extra data after the end of the array we can use that space so long as there is enough
    # space at the end that there won't be quadratic behavior with a mix of growth from both ends.
    # Specifically, we want to ensure that we will only do this operation once before
    # increasing the size of the array, and that we leave enough space at both the beginning and the end.
    if newlen < memlen && newoffset < memlen - newlen
        newoffset = div(memlen - newlen, 2) + 1
        newmem = mem
        unsafe_copyto!(newmem, newoffset + delta, mem, offset, len)
        for j in offset:min(newoffset + delta, offset + len)-1
            @inbounds unsetindex!(mem, j)
        end
    else
        newmem = array_new_memory(mem, newmemlen)
        unsafe_copyto!(newmem, newoffset + delta, mem, offset, len)
    end
    if ref !== a.ref
        throw(ConcurrencyViolationError("Vector can not be resized concurrently"))
    end
    setfield!(a, :ref, @inbounds memoryref(newmem, newoffset))
end

#@ base/array.jl:1151-1169
function _growbeg!(a::Vector, delta::Integer)
    @_noub_meta
    delta = Int(delta)
    delta == 0 && return # avoid attempting to index off the end
    delta >= 0 || throw(ArgumentError("grow requires delta >= 0"))
    ref = a.ref
    len = length(a)
    offset = memoryrefoffset(ref)
    newlen = checked_add(len, delta)
    # if offset is far enough advanced to fit data in existing memory without copying
    if delta <= offset - 1
        setfield!(a, :ref, @inbounds memoryref(ref, 1 - delta))
        setfield!(a, :size, (newlen,))
    else
        @noinline _growbeg_internal!(a, delta, len)
        setfield!(a, :size, (newlen,))
    end
    return
end

#@ base/array.jl:1171-1210
function _growend_internal!(a::Vector, delta::Int, len::Int)
    @_terminates_locally_meta
    ref = a.ref
    mem = ref.mem
    memlen = length(mem)
    newlen = checked_add(len, delta)
    offset = memoryrefoffset(ref)
    if offset < 1 || offset - 1 > memlen || len > memlen - (offset - 1)
        throw(ConcurrencyViolationError("Vector has invalid state. Don't modify internal fields incorrectly, or resize without correct locks"))
    end
    newmemlen = checked_add(offset - 1, newlen)

    if offset - 1 > newlen && offset - 1 - newlen > div(newlen, 4)
        # If the offset is far enough that we can copy without resizing
        # while maintaining proportional spacing on both ends of the array
        # note that this branch prevents infinite growth when doing combinations
        # of push! and popfirst! (i.e. when using a Vector as a queue)
        newmem = mem
        newoffset = div(newlen, 8) + 1
    else
        # grow either by our computed overallocation factor
        # or exactly the requested size, whichever is larger
        # TODO we should possibly increase the offset if the current offset is nonzero.
        newmemlen2 = max(overallocation(memlen), newmemlen)
        newmem = array_new_memory(mem, newmemlen2)
        newoffset = offset
    end
    newref = @inbounds memoryref(newmem, newoffset)
    unsafe_copyto!(newref, ref, len)
    if newmem === mem
        for j in max(offset, newoffset + len):offset+len-1
            @inbounds unsetindex!(mem, j)
        end
    end
    if ref !== a.ref
        @noinline throw(ConcurrencyViolationError("Vector can not be resized concurrently"))
    end
    setfield!(a, :ref, newref)
return
end

#@ base/array.jl:1212-1223
function _growend!(a::Vector, delta::Integer)
    @_noub_meta
    delta = Int(delta)
    delta >= 0 || throw(ArgumentError("grow requires delta >= 0"))
    ref = a.ref
    len = length(a)
    if length(ref.mem) - (memoryrefoffset(ref) - 1) - len < delta
        @noinline _growend_internal!(a, delta, len)
    end
    setfield!(a, :size, (len + delta,))
    return
end

#@ base/array.jl:1225-1270
function _growat!(a::Vector, i::Integer, delta::Integer)
    @_terminates_globally_noub_meta
    delta = Int(delta)
    i = Int(i)
    i == 1 && return _growbeg!(a, delta)
    len = length(a)
    len < typemax(Int) && i == len + 1 && return _growend!(a, delta)
    delta >= 0 || throw(ArgumentError("grow requires delta >= 0"))
    1 < i <= len || throw(BoundsError(a, i))
    ref = a.ref
    mem = ref.mem
    memlen = length(mem)
    newlen = checked_add(len, delta)
    offset = memoryrefoffset(ref)
    newmemlen = checked_add(offset - 1, newlen)

    # which side would we rather grow into?
    prefer_start = i <= div(len, 2)
    # if offset is far enough advanced to fit data in beginning of the memory
    if prefer_start && delta <= offset - 1
        newref = @inbounds memoryref(mem, offset - delta)
        unsafe_copyto!(newref, ref, i)
        setfield!(a, :ref, newref)
        setfield!(a, :size, (newlen,))
        for j in i:i+delta-1
            @inbounds unsetindex!(a, j)
        end
    elseif !prefer_start && memlen >= newmemlen
        unsafe_copyto!(mem, offset - 1 + delta + i, mem, offset - 1 + i, len - i + 1)
        setfield!(a, :size, (newlen,))
        for j in i:i+delta-1
            @inbounds unsetindex!(a, j)
        end
    else
        # since we will allocate the array in the middle of the memory we need at least 2*delta extra space
        # the +1 is because I didn't want to have an off by 1 error.
        newmemlen = max(overallocation(memlen), checked_add(len, checked_mul(2, delta), 1))
        newoffset = (newmemlen - newlen) ÷ 2 + 1
        newmem = array_new_memory(mem, newmemlen)
        newref = @inbounds memoryref(newmem, newoffset)
        unsafe_copyto!(newref, ref, i-1)
        unsafe_copyto!(newmem, newoffset + delta + i - 1, mem, offset + i - 1, len - i + 1)
        setfield!(a, :ref, newref)
        setfield!(a, :size, (newlen,))
    end
end

#@ base/array.jl:1273-1290
function _deletebeg!(a::Vector, delta::Integer)
    delta = Int(delta)
    len = length(a)
    # See comment in _deleteend!
    if unsigned(delta) > unsigned(len)
        throw(ArgumentError("_deletebeg! requires delta in 0:length(a)"))
    end
    for i in 1:delta
        @inbounds unsetindex!(a, i)
    end
    newlen = len - delta
    setfield!(a, :size, (newlen,))
    if newlen != 0 # if newlen==0 we could accidentally index past the memory
        newref = @inbounds memoryref(a.ref, delta + 1)
        setfield!(a, :ref, newref)
    end
    return
end

#@ base/array.jl:1291-1306
function _deleteend!(a::Vector, delta::Integer)
    delta = Int(delta)
    len = length(a)
    # Do the comparison unsigned, to so the compiler knows `len` cannot be negative.
    # This works because if delta is negative, it will overflow and still trigger.
    # This enables the compiler to skip the check sometimes.
    if unsigned(delta) > unsigned(len)
        throw(ArgumentError("_deleteend! requires delta in 0:length(a)"))
    end
    newlen = len - delta
    for i in newlen+1:len
        @inbounds unsetindex!(a, i)
    end
    setfield!(a, :size, (newlen,))
    return
end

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
