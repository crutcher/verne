# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0360 is one program asking for ndigits.
# which on the original calls selected intfuncs.jl:874.

# base/int.jl:10
const BitSigned32_types      = (Int8, Int16, Int32)

# base/int.jl:14
const BitSigned64_types      = (BitSigned32_types..., Int64)

# base/int.jl:18
const BitSigned_types        = (BitSigned64_types..., Int128)

# base/int.jl:34
const BitSigned        = Union{BitSigned_types...}

# base/int.jl:188
# In Main, flipsign_int → Core.Intrinsics.flipsign_int.
flipsign(x::T, y::T) where {T<:BitSigned} = Core.Intrinsics.flipsign_int(x, y)

# base/int.jl:234
abs(x::Signed) = flipsign(x,x)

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

# base/essentials.jl:787-794
# In Main, bitcast → Core.Intrinsics.bitcast.
function reinterpret(::Type{Out}, x) where {Out}
    @inline
    if isprimitivetype(Out) && isprimitivetype(typeof(x))
        return Core.Intrinsics.bitcast(Out, x)
    end
    # only available when Base is fully loaded.
    return _reinterpret(Out, x)
end

# base/essentials.jl:720
unsigned(x::Int) = reinterpret(UInt, x)

# base/int.jl:10-11
const BitSigned32_types      = (Int8, Int16, Int32)
const BitUnsigned32_types    = (UInt8, UInt16, UInt32)

# base/int.jl:14-15
const BitSigned64_types      = (BitSigned32_types..., Int64)
const BitUnsigned64_types    = (BitUnsigned32_types..., UInt64)

# base/int.jl:18-20
const BitSigned_types        = (BitSigned64_types..., Int128)
const BitUnsigned_types      = (BitUnsigned64_types..., UInt128)
const BitInteger_types       = (BitSigned_types..., BitUnsigned_types...)

# base/int.jl:36
const BitInteger       = Union{BitInteger_types...}

# base/int.jl:492
# In Main, ctlz_int → Core.Intrinsics.ctlz_int.
leading_zeros(x::BitInteger) = (Core.Intrinsics.ctlz_int(x) % Int)::Int

# base/int.jl:573
top_set_bit(x::BitInteger) = 8sizeof(x) - leading_zeros(x)

# base/int.jl:11
const BitUnsigned32_types    = (UInt8, UInt16, UInt32)

# base/int.jl:15
const BitUnsigned64_types    = (BitUnsigned32_types..., UInt64)

# base/int.jl:31
const BitUnsigned64    = Union{BitUnsigned64_types...}

# base/intfuncs.jl:718-729
# In Main, Base.BitUnsigned64 → BitUnsigned64.
const powers_of_ten = [
    0x0000000000000001, 0x000000000000000a, 0x0000000000000064, 0x00000000000003e8,
    0x0000000000002710, 0x00000000000186a0, 0x00000000000f4240, 0x0000000000989680,
    0x0000000005f5e100, 0x000000003b9aca00, 0x00000002540be400, 0x000000174876e800,
    0x000000e8d4a51000, 0x000009184e72a000, 0x00005af3107a4000, 0x00038d7ea4c68000,
    0x002386f26fc10000, 0x016345785d8a0000, 0x0de0b6b3a7640000, 0x8ac7230489e80000,
]
function bit_ndigits0z(x::BitUnsigned64)
    lz = top_set_bit(x)
    nd = (1233*lz)>>12+1
    return nd - (x < powers_of_ten[nd])
end

# base/essentials.jl:841
sizeof(x) = Core.sizeof(x)

# base/intfuncs.jl:764-796
# In Main, @constprop → Base.@constprop, Base.BitInteger → BitInteger.
function ndigits0zpb(x::Integer, b::Integer)
    Base.@constprop :aggressive
    # precondition: b > 1
    x == 0 && return 0
    b = Int(b)
    x = abs(x)
    if x isa BitInteger
        x = unsigned(x)::Unsigned
        b == 2  && return top_set_bit(x)
        b == 8  && return (top_set_bit(x) + 2) ÷ 3
        b == 16 && return sizeof(x)<<1 - leading_zeros(x)>>2
        b == 10 && return bit_ndigits0z(x)
        if ispow2(b)
            dv, rm = divrem(top_set_bit(x), trailing_zeros(b))
            return iszero(rm) ? dv : dv + 1
        end
    end

    d = 0
    while x > typemax(Int)
        x = div(x,b)
        d += 1
    end
    x = div(x,b)
    d += 1

    m = 1
    while m <= x
        m *= b
        d += 1
    end
    return d
end

# base/intfuncs.jl:829-838
# In Main, @constprop → Base.@constprop.
function ndigits0z(x::Integer, b::Integer)
    Base.@constprop :aggressive
    if b < -1
        ndigits0znb(x, b)
    elseif b > 1
        ndigits0zpb(x, b)
    else
        throw(DomainError(b, "The base must not be in `[-1, 0, 1]`."))
    end
end

# base/intfuncs.jl:874
ndigits(x::Integer; base::Integer=10, pad::Integer=1) = max(pad, ndigits0z(x, base))

# Calls
println(ndigits(0))
println(ndigits(1))
println(ndigits(-1))
println(ndigits(2))
println(ndigits(-7))
println(ndigits(42))
println(ndigits(typemin(Int)))
println(ndigits(typemax(Int)))
