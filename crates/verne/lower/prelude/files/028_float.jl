# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/float.jl:508-522
function _to_float(number::U, ep) where {U<:Unsigned}
    F = floattype(U)
    S = signed(U)
    epint = unsafe_trunc(S,ep)
    lz::signed(U) = unsafe_trunc(S, Core.Intrinsics.ctlz_int(number) - U(exponent_bits(F)))
    number <<= lz
    epint -= lz
    if epint >= 0
        bits = number & significand_mask(F)
        bits |= ((epint + S(1)) << significand_bits(F)) & exponent_mask(F)
    else
        bits = (number >> -epint) & significand_mask(F)
    end
    return reinterpret(F, bits)
end

#@ base/float.jl:524-588
function rem_internal(x::T, y::T) where {T<:IEEEFloat}
    @_terminates_locally_meta
    xuint = reinterpret(Unsigned, x)
    yuint = reinterpret(Unsigned, y)
    if xuint <= yuint
        if xuint < yuint
            return x
        end
        return zero(T)
    end

    e_x = unbiased_exponent(x)
    e_y = unbiased_exponent(y)
    # Most common case where |y| is "very normal" and |x/y| < 2^EXPONENT_WIDTH
    if e_y > (significand_bits(T)) && (e_x - e_y) <= (exponent_bits(T))
        m_x = explicit_mantissa_noinfnan(x)
        m_y = explicit_mantissa_noinfnan(y)
        d = urem_int((m_x << (e_x - e_y)),  m_y)
        iszero(d) && return zero(T)
        return _to_float(d, e_y - uinttype(T)(1))
    end
    # Both are subnormals
    if e_x == 0 && e_y == 0
        return reinterpret(T, urem_int(xuint, yuint) & significand_mask(T))
    end

    m_x = explicit_mantissa_noinfnan(x)
    e_x -= uinttype(T)(1)
    m_y = explicit_mantissa_noinfnan(y)
    lz_m_y = uinttype(T)(exponent_bits(T))
    if e_y > 0
        e_y -= uinttype(T)(1)
    else
        m_y = mantissa(y)
        lz_m_y = Core.Intrinsics.ctlz_int(m_y)
    end

    tz_m_y = Core.Intrinsics.cttz_int(m_y)
    sides_zeroes_cnt = lz_m_y + tz_m_y

    # n>0
    exp_diff = e_x - e_y
    # Shift hy right until the end or n = 0
    right_shift = min(exp_diff, tz_m_y)
    m_y >>= right_shift
    exp_diff -= right_shift
    e_y += right_shift
    # Shift hx left until the end or n = 0
    left_shift = min(exp_diff, uinttype(T)(exponent_bits(T)))
    m_x <<= left_shift
    exp_diff -= left_shift

    m_x = urem_int(m_x, m_y)
    iszero(m_x) && return zero(T)
    iszero(exp_diff) && return _to_float(m_x, e_y)

    while exp_diff > sides_zeroes_cnt
        exp_diff -= sides_zeroes_cnt
        m_x <<= sides_zeroes_cnt
        m_x = urem_int(m_x, m_y)
    end
    m_x <<= exp_diff
    m_x = urem_int(m_x, m_y)
    return _to_float(m_x, e_y)
end

#@ base/float.jl:590-598
function rem(x::T, y::T) where {T<:IEEEFloat}
    if isfinite(x) && !iszero(x) && isfinite(y) && !iszero(y)
        return copysign(rem_internal(abs(x), abs(y)), x)
    elseif isinf(x) || isnan(y) || iszero(y)  # y can still be Inf
        return T(NaN)
    else
        return x
    end
end

#@ base/float.jl:600-612
function mod(x::T, y::T) where T<:AbstractFloat
    if isinf(y) && isfinite(x)
        return x
    end
    r = rem(x,y)
    if r == 0
        copysign(r,y)
    elseif (r > 0) ⊻ (y > 0)
        r+y
    else
        r
    end
end

#@ base/float.jl:615-615
==(x::T, y::T) where {T<:IEEEFloat} = eq_float(x, y)

#@ base/float.jl:616-616
<( x::T, y::T) where {T<:IEEEFloat} = lt_float(x, y)

#@ base/float.jl:617-617
<=(x::T, y::T) where {T<:IEEEFloat} = le_float(x, y)

#@ base/float.jl:619-619
isequal(x::T, y::T) where {T<:IEEEFloat} = fpiseq(x, y)

#@ base/float.jl:622-627
function _fpint(x)
    @inline
    IntT = inttype(typeof(x))
    ix = reinterpret(IntT, x)
    return ifelse(ix < zero(IntT), ix ⊻ typemax(IntT), ix)
end

#@ base/float.jl:629-634
function isless(a::T, b::T) where T<:IEEEFloat
    @inline
    (isnan(a) || isnan(b)) && return !isnan(a)

    return _fpint(a) < _fpint(b)
end

#@ base/float.jl:649-677 made 652
function ==(x::Float32, y::Int64)
    fy = (Float32)(y)
    ((x == fy) & (fy != 9.223372f18)) & (y == unsafe_trunc(Int64, fy))
end

#@ base/float.jl:649-677 made 656
y::Int64 == x::Float32 = x == y

#@ base/float.jl:649-677 made 658
function <(x::Int64, y::Float32)
    fx = (Float32)(x)
    (fx < y) | (fx == y) & ((fx == 9.223372f18) | (x < unsafe_trunc(Int64, fx)))
end

#@ base/float.jl:649-677 made 662
function <=(x::Int64, y::Float32)
    fx = (Float32)(x)
    (fx < y) | (fx == y) & ((fx == 9.223372f18) | (x <= unsafe_trunc(Int64, fx)))
end

#@ base/float.jl:649-677 made 667
function <(x::Float32, y::Int64)
    fy = (Float32)(y)
    (x < fy) | ((x == fy) & (fy < 9.223372f18)) & (unsafe_trunc(Int64, fy) < y)
end

#@ base/float.jl:649-677 made 671
function <=(x::Float32, y::Int64)
    fy = (Float32)(y)
    (x < fy) | ((x == fy) & (fy < 9.223372f18)) & (unsafe_trunc(Int64, fy) <= y)
end

#@ base/float.jl:649-677 made 652
function ==(x::Float64, y::Int64)
    fy = (Float64)(y)
    ((x == fy) & (fy != 9.223372036854776e18)) & (y == unsafe_trunc(Int64, fy))
end

#@ base/float.jl:649-677 made 656
y::Int64 == x::Float64 = x == y

#@ base/float.jl:649-677 made 658
function <(x::Int64, y::Float64)
    fx = (Float64)(x)
    (fx < y) | (fx == y) & ((fx == 9.223372036854776e18) | (x < unsafe_trunc(Int64, fx)))
end

#@ base/float.jl:649-677 made 662
function <=(x::Int64, y::Float64)
    fx = (Float64)(x)
    (fx < y) | (fx == y) & ((fx == 9.223372036854776e18) | (x <= unsafe_trunc(Int64, fx)))
end

#@ base/float.jl:649-677 made 667
function <(x::Float64, y::Int64)
    fy = (Float64)(y)
    (x < fy) | ((x == fy) & (fy < 9.223372036854776e18)) & (unsafe_trunc(Int64, fy) < y)
end

#@ base/float.jl:649-677 made 671
function <=(x::Float64, y::Int64)
    fy = (Float64)(y)
    (x < fy) | ((x == fy) & (fy < 9.223372036854776e18)) & (unsafe_trunc(Int64, fy) <= y)
end

#@ base/float.jl:649-677 made 652
function ==(x::Float32, y::UInt64)
    fy = (Float32)(y)
    ((x == fy) & (fy != 1.8446744f19)) & (y == unsafe_trunc(UInt64, fy))
end

#@ base/float.jl:649-677 made 656
y::UInt64 == x::Float32 = x == y

#@ base/float.jl:649-677 made 658
function <(x::UInt64, y::Float32)
    fx = (Float32)(x)
    (fx < y) | (fx == y) & ((fx == 1.8446744f19) | (x < unsafe_trunc(UInt64, fx)))
end

#@ base/float.jl:649-677 made 662
function <=(x::UInt64, y::Float32)
    fx = (Float32)(x)
    (fx < y) | (fx == y) & ((fx == 1.8446744f19) | (x <= unsafe_trunc(UInt64, fx)))
end

#@ base/float.jl:649-677 made 667
function <(x::Float32, y::UInt64)
    fy = (Float32)(y)
    (x < fy) | ((x == fy) & (fy < 1.8446744f19)) & (unsafe_trunc(UInt64, fy) < y)
end

#@ base/float.jl:649-677 made 671
function <=(x::Float32, y::UInt64)
    fy = (Float32)(y)
    (x < fy) | ((x == fy) & (fy < 1.8446744f19)) & (unsafe_trunc(UInt64, fy) <= y)
end

#@ base/float.jl:649-677 made 652
function ==(x::Float64, y::UInt64)
    fy = (Float64)(y)
    ((x == fy) & (fy != 1.8446744073709552e19)) & (y == unsafe_trunc(UInt64, fy))
end

#@ base/float.jl:649-677 made 656
y::UInt64 == x::Float64 = x == y

#@ base/float.jl:649-677 made 658
function <(x::UInt64, y::Float64)
    fx = (Float64)(x)
    (fx < y) | (fx == y) & ((fx == 1.8446744073709552e19) | (x < unsafe_trunc(UInt64, fx)))
end

#@ base/float.jl:649-677 made 662
function <=(x::UInt64, y::Float64)
    fx = (Float64)(x)
    (fx < y) | (fx == y) & ((fx == 1.8446744073709552e19) | (x <= unsafe_trunc(UInt64, fx)))
end

#@ base/float.jl:649-677 made 667
function <(x::Float64, y::UInt64)
    fy = (Float64)(y)
    (x < fy) | ((x == fy) & (fy < 1.8446744073709552e19)) & (unsafe_trunc(UInt64, fy) < y)
end

#@ base/float.jl:649-677 made 671
function <=(x::Float64, y::UInt64)
    fy = (Float64)(y)
    (x < fy) | ((x == fy) & (fy < 1.8446744073709552e19)) & (unsafe_trunc(UInt64, fy) <= y)
end

#@ base/float.jl:649-677 made 652
function ==(x::Float32, y::Int128)
    fy = (Float32)(y)
    ((x == fy) & (fy != 1.7014118f38)) & (y == unsafe_trunc(Int128, fy))
end

#@ base/float.jl:649-677 made 656
y::Int128 == x::Float32 = x == y

#@ base/float.jl:649-677 made 658
function <(x::Int128, y::Float32)
    fx = (Float32)(x)
    (fx < y) | (fx == y) & ((fx == 1.7014118f38) | (x < unsafe_trunc(Int128, fx)))
end

#@ base/float.jl:649-677 made 662
function <=(x::Int128, y::Float32)
    fx = (Float32)(x)
    (fx < y) | (fx == y) & ((fx == 1.7014118f38) | (x <= unsafe_trunc(Int128, fx)))
end

#@ base/float.jl:649-677 made 667
function <(x::Float32, y::Int128)
    fy = (Float32)(y)
    (x < fy) | ((x == fy) & (fy < 1.7014118f38)) & (unsafe_trunc(Int128, fy) < y)
end

#@ base/float.jl:649-677 made 671
function <=(x::Float32, y::Int128)
    fy = (Float32)(y)
    (x < fy) | ((x == fy) & (fy < 1.7014118f38)) & (unsafe_trunc(Int128, fy) <= y)
end

#@ base/float.jl:649-677 made 652
function ==(x::Float64, y::Int128)
    fy = (Float64)(y)
    ((x == fy) & (fy != 1.7014118346046923e38)) & (y == unsafe_trunc(Int128, fy))
end

#@ base/float.jl:649-677 made 656
y::Int128 == x::Float64 = x == y

#@ base/float.jl:649-677 made 658
function <(x::Int128, y::Float64)
    fx = (Float64)(x)
    (fx < y) | (fx == y) & ((fx == 1.7014118346046923e38) | (x < unsafe_trunc(Int128, fx)))
end

#@ base/float.jl:649-677 made 662
function <=(x::Int128, y::Float64)
    fx = (Float64)(x)
    (fx < y) | (fx == y) & ((fx == 1.7014118346046923e38) | (x <= unsafe_trunc(Int128, fx)))
end

#@ base/float.jl:649-677 made 667
function <(x::Float64, y::Int128)
    fy = (Float64)(y)
    (x < fy) | ((x == fy) & (fy < 1.7014118346046923e38)) & (unsafe_trunc(Int128, fy) < y)
end

#@ base/float.jl:649-677 made 671
function <=(x::Float64, y::Int128)
    fy = (Float64)(y)
    (x < fy) | ((x == fy) & (fy < 1.7014118346046923e38)) & (unsafe_trunc(Int128, fy) <= y)
end

#@ base/float.jl:649-677 made 652
function ==(x::Float32, y::UInt128)
    fy = (Float32)(y)
    ((x == fy) & (fy != Inf32)) & (y == unsafe_trunc(UInt128, fy))
end

#@ base/float.jl:649-677 made 656
y::UInt128 == x::Float32 = x == y
