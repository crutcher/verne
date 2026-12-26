# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0344 is one program asking for bitstring.
# which on the original calls selected intfuncs.jl:1140.

# base/essentials.jl:544-550
# In Main, @_foldable_meta → Base.@_foldable_meta.
function unwrap_unionall(@nospecialize(a))
    Base.@_foldable_meta
    while isa(a,UnionAll)
        a = a.body
    end
    return a
end

# base/runtime_internals.jl:890-896
# In Main, @_total_meta → Base.@_total_meta.
function isprimitivetype(@nospecialize t)
    Base.@_total_meta
    t = unwrap_unionall(t)
    # TODO: what to do for `Union`?
    isa(t, DataType) || return false
    return (t.flags & 0x0080) == 0x0080
end

# base/strings/string.jl:165-167
const _string_n_override = 0x04ee
@eval _string_n(n::Integer) = $(Expr(:foreigncall, QuoteNode(:jl_alloc_string), Ref{String},
    :(Core.svec(Csize_t)), 1, QuoteNode((:ccall, _string_n_override, false)), :(convert(Csize_t, n))))

# base/strings/string.jl:188-189
pointer(s::String) = unsafe_convert(Ptr{UInt8}, s)
pointer(s::String, i::Integer) = pointer(s) + Int(i)::Int - 1

# base/essentials.jl:745
unsafe_convert(::Type{Ptr{UInt8}}, s::String) = ccall(:jl_string_ptr, Ptr{UInt8}, (Any,), s)

# base/pointer.jl:178
# In Main, pointerset → Core.Intrinsics.pointerset.
unsafe_store!(p::Ptr{T}, x, i::Integer=1) where {T} = Core.Intrinsics.pointerset(p, convert(T,x), Int(i), 1)

# base/intfuncs.jl:1140-1167
# In Main, bitcast → Core.Intrinsics.bitcast, zext_int → Core.Intrinsics.zext_int, trunc_int → Core.Intrinsics.trunc_int, lshr_int → Core.Intrinsics.lshr_int.
function bitstring(x::T) where {T}
    isprimitivetype(T) || throw(ArgumentError(LazyString(T, " not a primitive type")))
    sz = Core.bitsizeof(T)
    onebyte = sz == 8
    subbyte = sz < 8
    str = _string_n(sz)
    GC.@preserve str begin
        p = pointer(str)
        i = sz
        while i >= 4
            b = UInt32(onebyte ? Core.Intrinsics.bitcast(UInt8, x) : subbyte ? Core.Intrinsics.zext_int(UInt8, x) : Core.Intrinsics.trunc_int(UInt8, x))
            d = 0x30303030 +% ((b *% 0x08040201) >> 0x3) & 0x01010101
            unsafe_store!(p, (d >> 0x00) % UInt8, i-3)
            unsafe_store!(p, (d >> 0x08) % UInt8, i-2)
            unsafe_store!(p, (d >> 0x10) % UInt8, i-1)
            unsafe_store!(p, (d >> 0x18) % UInt8, i)
            x = Core.Intrinsics.lshr_int(x, 4)
            i -= 4
        end
        while i > 0
            b = UInt8(onebyte ? Core.Intrinsics.bitcast(UInt8, x) : subbyte ? Core.Intrinsics.zext_int(UInt8, x) : Core.Intrinsics.trunc_int(UInt8, x))
            unsafe_store!(p, 0x30 + (b & 0x01), i)
            x = Core.Intrinsics.lshr_int(x, 1)
            i -= 1
        end
    end
    return str
end

# Calls
println(bitstring(Int8(0)))
println(bitstring(Int8(-1)))
println(bitstring(Int8(1)))
println(bitstring(Int8(-128)))
println(bitstring(Int8(127)))
println(bitstring(Int8(42)))
