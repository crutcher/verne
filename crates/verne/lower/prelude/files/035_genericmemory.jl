# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/genericmemory.jl:64-64
IndexStyle(::Type{<:GenericMemory}) = IndexLinear()

#@ base/genericmemory.jl:66-66
parent(ref::GenericMemoryRef) = ref.mem

#@ base/genericmemory.jl:87-87
memoryindex(ref::GenericMemoryRef) = memoryrefoffset(ref)

#@ base/genericmemory.jl:89-89
pointer(mem::GenericMemoryRef) = unsafe_convert(Ptr{Cvoid}, mem) # no bounds check, even for empty array

#@ base/genericmemory.jl:119-119
unsetindex!(A::MemoryRef) = (@_propagate_inbounds_meta; Core.memoryrefunset!(A, :not_atomic, @_boundscheck); A)

#@ base/genericmemory.jl:148-148
unsetindex!(A::Memory, i::Int) = (@_propagate_inbounds_meta; unsetindex!(memoryref(A, i)); A)

#@ base/genericmemory.jl:149-149
unsetindex!(A::Union{Array, Memory}, i::Integer) = unsetindex!(A, to_index(i))

#@ base/genericmemory.jl:160-164
function unsetindex_atomic!(A::AtomicMemoryRef, order::Symbol)
    @_propagate_inbounds_meta
    Core.memoryrefunset!(A, order, @_boundscheck)
    return A
end

#@ base/genericmemory.jl:175-179
function unsetindex_atomic!(A::AtomicMemory, order::Symbol, i::Int)
    @_propagate_inbounds_meta
    unsetindex_atomic!(memoryref(A, i), order)
    return A
end

#@ base/genericmemory.jl:181-183
function unsetindex_atomic!(A::AtomicMemory, order::Symbol, i::Integer)
    return unsetindex_atomic!(A, order, to_index(i))
end

#@ base/genericmemory.jl:185-185
elsize(@nospecialize _::Type{A}) where {T,A<:GenericMemory{<:Any,T}} = aligned_sizeof(T) # XXX: probably supposed to be the stride?

#@ base/genericmemory.jl:186-186
sizeof(a::GenericMemory) = Core.sizeof(a)

#@ base/genericmemory.jl:189-193
function isassigned(a::GenericMemory, i::Int)
    @inline
    @boundscheck checkbounds(Bool, a, i) || return false
    return @inbounds memoryref_isassigned(memoryref(a, i), default_access_order(a), false)
end

#@ base/genericmemory.jl:195-195
isassigned(a::GenericMemoryRef) = memoryref_isassigned(a, default_access_order(a), @_boundscheck)

#@ base/genericmemory.jl:198-214 signature
function unsafe_copyto!(dest::MemoryRef{T}, src::MemoryRef{T}, n) where {T}
    n == 0 && return dest
    @boundscheck memoryref(dest, n), memoryref(src, n)
    Core._genericmemory_copyto(dest, src, Int(n))
    return dest
end

#@ base/genericmemory.jl:216-221
function unsafe_copyto!(dest::GenericMemoryRef, src::GenericMemoryRef, n)
    n == 0 && return dest
    @boundscheck memoryref(dest, n), memoryref(src, n)
    unsafe_copyto!(dest.mem, memoryrefoffset(dest), src.mem, memoryrefoffset(src), n)
    return dest
end

#@ base/genericmemory.jl:223-227
function unsafe_copyto!(dest::Memory{T}, doffs, src::Memory{T}, soffs, n) where{T}
    n == 0 && return dest
    unsafe_copyto!(memoryref(dest, doffs), memoryref(src, soffs), n)
    return dest
end

#@ base/genericmemory.jl:230-255
function unsafe_copyto!(dest::Memory, doffs, src::Memory, soffs, n)
    @_terminates_locally_meta
    n == 0 && return dest
    # use pointer math to determine if they are deemed to alias
    destp = pointer(dest, doffs)
    srcp = pointer(src, soffs)
    endp = pointer(src, soffs + n - 1)
    @inbounds if destp < srcp || destp > endp
        for i = 1:n
            if isassigned(src, soffs + i - 1)
                dest[doffs + i - 1] = src[soffs + i - 1]
            else
                unsetindex!(dest, doffs + i - 1)
            end
        end
    else
        for i = n:-1:1
            if isassigned(src, soffs + i - 1)
                dest[doffs + i - 1] = src[soffs + i - 1]
            else
                unsetindex!(dest, doffs + i - 1)
            end
        end
    end
    return dest
end

#@ base/genericmemory.jl:257-263
function copy(a::T) where {T<:Memory}
    # `copy` only throws when the size exceeds the max allocation size,
    # but since we're copying an existing array, we're guaranteed that this will not happen.
    @_nothrow_meta
    newmem = T(undef, length(a))
    @inbounds unsafe_copyto!(newmem, 1, a, 1, length(a))
end

#@ base/genericmemory.jl:265-265
copyto!(dest::Memory, src::Memory) = copyto!(dest, 1, src, 1, length(src))

#@ base/genericmemory.jl:266-267
copyto!(dest::Memory, doffs::Integer, src::Memory, soffs::Integer, n::Integer) =
    _copyto_impl!(dest, doffs, src, soffs, n)

#@ base/genericmemory.jl:272-273
similar(a::GenericMemory) =
    typeof(a)(undef, length(a))

#@ base/genericmemory.jl:274-275
similar(a::GenericMemory{kind,<:Any,AS}, T::Type) where {kind,AS} =
    GenericMemory{kind,T,AS}(undef, length(a))

#@ base/genericmemory.jl:276-277
similar(a::GenericMemory, m::Int) =
    typeof(a)(undef, m)

#@ base/genericmemory.jl:278-279
similar(a::GenericMemory{kind,<:Any,AS}, T::Type, dims::Dims{1}) where {kind,AS} =
    GenericMemory{kind,T,AS}(undef, dims[1])

#@ base/genericmemory.jl:280-281
similar(a::GenericMemory, dims::Dims{1}) =
    typeof(a)(undef, dims[1])

#@ base/genericmemory.jl:283-290 signature
function fill!(a::Union{Memory{UInt8}, Memory{Int8}}, x::Integer)
    T = eltype(a)
    v = x isa T ? x : convert(T, x)
    i = 0
    while i !== length(a)
        i = i + 1
        a[i] = v
    end
    return a
end

#@ base/genericmemory.jl:294-294
convert(::Type{T}, a::AbstractArray) where {T<:Memory} = a isa T ? a : T(a)::T

#@ base/genericmemory.jl:296-296
promote_rule(a::Type{Memory{T}}, b::Type{Memory{S}}) where {T,S} = el_same(promote_type(T,S), a, b)

#@ base/genericmemory.jl:301-301
Memory{T}(x::AbstractArray{S,1}) where {T,S} = copyto_axcheck!(Memory{T}(undef, size(x)), x)

#@ base/genericmemory.jl:308-317
function getindex(A::Memory, I::AbstractUnitRange{<:Integer})
    @inline
    @boundscheck checkbounds(A, I)
    lI = length(I)
    X = similar(A, axes(I))
    if lI > 0
        copyto!(X, firstindex(X), A, first(I), lI)
    end
    return X
end

#@ base/genericmemory.jl:320-320
getindex(a::Memory, r::AbstractUnitRange{Bool}) = getindex(a, to_index(r))

#@ base/genericmemory.jl:322-322
getindex(A::Memory, c::Colon) = copy(A)

#@ base/genericmemory.jl:326-331
function _setindex!(A::Memory{T}, x::T, i1::Int) where {T}
    @_noub_if_noinbounds_meta
    (@_boundscheck) && checkbounds(A, i1)
    memoryrefset!(memoryrefnew(memoryref(A), i1, false), x, :not_atomic, false)
    return A
end

#@ base/genericmemory.jl:333-337
function setindex!(A::Memory{T}, x, i1::Int) where {T}
    @_propagate_inbounds_meta
    val = x isa T ? x : convert(T,x)::T
    return _setindex!(A, val, i1)
end

#@ base/genericmemory.jl:339-343
function setindex!(A::Memory{T}, x, i1::Int, i2::Int, I::Int...) where {T}
    @inline
    @boundscheck (i2 == 1 && all(==(1), I)) || throw_boundserror(A, i1, i2, I...)
    setindex!(A, x, i1)
end

#@ base/genericmemory.jl:346-355
function setindex!(A::Memory{T}, X::Memory{T}, I::AbstractUnitRange{Int}) where T
    @inline
    @boundscheck checkbounds(A, I)
    lI = length(I)
    setindex_shape_check(X, lI)
    if lI > 0
        unsafe_copyto!(A, first(I), X, 1, lI)
    end
    return A
end

#@ base/genericmemory.jl:356-364
function setindex!(A::Memory{T}, X::Memory{T}, c::Colon) where T
    @inline
    lI = length(A)
    setindex_shape_check(X, lI)
    if lI > 0
        unsafe_copyto!(A, 1, X, 1, lI)
    end
    return A
end

#@ base/genericmemory.jl:367-376 signature
function cmp(a::Memory{UInt8}, b::Memory{UInt8})
    n = min(length(a), length(b))
    i = 0
    while i !== n
        i = i + 1
        a[i] === b[i] || return a[i] < b[i] ? -1 : +1
    end
    return cmp(length(a), length(b))
end

#@ base/genericmemory.jl:378-378
const BitIntegerMemory{N} = Union{map(T->Memory{T}, BitInteger_types)...}

#@ base/genericmemory.jl:380-393 signature
function ==(a::M, b::M) where {M <: BitIntegerMemory}
    length(a) === length(b) || return false
    i = 0
    while i !== length(a)
        i = i + 1
        a[i] === b[i] || return false
    end
    return true
end

#@ base/genericmemory.jl:404-413
function indcopy(sz::Dims, I::GenericMemory)
    n = length(I)
    s = sz[n]
    for i = n+1:length(sz)
        s *= sz[i]
    end
    dst = eltype(I)[_findin(I[i], i < n ? (1:sz[i]) : (1:s)) for i = 1:n]
    src = eltype(I)[I[i][_findin(I[i], i < n ? (1:sz[i]) : (1:s))] for i = 1:n]
    dst, src
end

#@ base/genericmemory.jl:416-420
function getindex_atomic(mem::GenericMemory, order::Symbol, i::Int)
    @_propagate_inbounds_meta
    memref = memoryref(mem, i)
    return memoryrefget(memref, order, @_boundscheck)
end

#@ base/genericmemory.jl:422-432
function setindex_atomic!(mem::GenericMemory, order::Symbol, val, i::Int)
    @_propagate_inbounds_meta
    T = eltype(mem)
    memref = memoryref(mem, i)
    return memoryrefset!(
        memref,
        val isa T ? val : convert(T, val)::T,
        order,
        @_boundscheck
    )
end

#@ base/genericmemory.jl:434-451
function setindexonce_atomic!(
    mem::GenericMemory,
    success_order::Symbol,
    fail_order::Symbol,
    val,
    i::Int,
)
    @_propagate_inbounds_meta
    T = eltype(mem)
    memref = memoryref(mem, i)
    return Core.memoryrefsetonce!(
        memref,
        val isa T ? val : convert(T, val)::T,
        success_order,
        fail_order,
        @_boundscheck
    )
end

#@ base/genericmemory.jl:453-457
function modifyindex_atomic!(mem::GenericMemory, order::Symbol, op, val, i::Int)
    @_propagate_inbounds_meta
    memref = memoryref(mem, i)
    return Core.memoryrefmodify!(memref, op, val, order, @_boundscheck)
end

#@ base/genericmemory.jl:459-469
function swapindex_atomic!(mem::GenericMemory, order::Symbol, val, i::Int)
    @_propagate_inbounds_meta
    T = eltype(mem)
    memref = memoryref(mem, i)
    return Core.memoryrefswap!(
        memref,
        val isa T ? val : convert(T, val)::T,
        order,
        @_boundscheck
    )
end
