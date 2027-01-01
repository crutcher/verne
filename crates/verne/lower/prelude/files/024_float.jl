# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float64}, ::Type{UInt32}) = Float64

#@ base/float.jl:243-256 made 252
(::Type{Float64})(x::UInt64) = uitofp(Float64, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float64}, ::Type{UInt64}) = Float64

#@ base/float.jl:258-258
promote_rule(::Type{Float64}, ::Type{UInt128}) = Float64

#@ base/float.jl:259-259
promote_rule(::Type{Float64}, ::Type{Int128}) = Float64

#@ base/float.jl:260-260
promote_rule(::Type{Float32}, ::Type{UInt128}) = Float32

#@ base/float.jl:261-261
promote_rule(::Type{Float32}, ::Type{Int128}) = Float32

#@ base/float.jl:262-262
promote_rule(::Type{Float16}, ::Type{UInt128}) = Float16

#@ base/float.jl:263-263
promote_rule(::Type{Float16}, ::Type{Int128}) = Float16

#@ base/float.jl:367-367
float(x) = AbstractFloat(x)

#@ base/float.jl:384-384
float(::Type{T}) where {T<:Number} = typeof(float(zero(T)))

#@ base/float.jl:385-385
float(::Type{T}) where {T<:AbstractFloat} = T

#@ base/float.jl:386-386
float(::Type{Union{}}) = Union{}

#@ base/float.jl:387-387
float(::Type{Union{}}, slurp...) = throw(MethodError(float, (Union{}, slurp...)))

#@ base/float.jl:406-406
function unsafe_trunc end

#@ base/float.jl:408-412 made 410
unsafe_trunc(::Type{Int8}, x::IEEEFloat) = fptosi(Int8, x)

#@ base/float.jl:408-412 made 410
unsafe_trunc(::Type{Int16}, x::IEEEFloat) = fptosi(Int16, x)

#@ base/float.jl:408-412 made 410
unsafe_trunc(::Type{Int32}, x::IEEEFloat) = fptosi(Int32, x)

#@ base/float.jl:408-412 made 410
unsafe_trunc(::Type{Int64}, x::IEEEFloat) = fptosi(Int64, x)

#@ base/float.jl:413-417 made 415
unsafe_trunc(::Type{UInt8}, x::IEEEFloat) = fptoui(UInt8, x)

#@ base/float.jl:413-417 made 415
unsafe_trunc(::Type{UInt16}, x::IEEEFloat) = fptoui(UInt16, x)

#@ base/float.jl:413-417 made 415
unsafe_trunc(::Type{UInt32}, x::IEEEFloat) = fptoui(UInt32, x)

#@ base/float.jl:413-417 made 415
unsafe_trunc(::Type{UInt64}, x::IEEEFloat) = fptoui(UInt64, x)

#@ base/float.jl:419-430
function unsafe_trunc(::Type{UInt128}, x::Float64)
    xu = reinterpret(UInt64,x)
    # use `% Int` instead of `Int(...)` to preserve `:nothrow` (the shifted value
    # fits in 11 bits, but `Int(::UInt64)` would otherwise add a bounds check)
    k = ((xu >> 52) % Int) & 0x07ff - 1075
    xu = (xu & 0x000f_ffff_ffff_ffff) | 0x0010_0000_0000_0000
    if k <= 0
        UInt128(xu >> -k)
    else
        UInt128(xu) << k
    end
end

#@ base/float.jl:431-433
function unsafe_trunc(::Type{Int128}, x::Float64)
    copysign(unsafe_trunc(UInt128,x) % Int128, x)
end

#@ base/float.jl:435-444
function unsafe_trunc(::Type{UInt128}, x::Float32)
    xu = reinterpret(UInt32,x)
    k = Int(xu >> 23) & 0x00ff - 150
    xu = (xu & 0x007f_ffff) | 0x0080_0000
    if k <= 0
        UInt128(xu >> -k)
    else
        UInt128(xu) << k
    end
end

#@ base/float.jl:445-447
function unsafe_trunc(::Type{Int128}, x::Float32)
    copysign(unsafe_trunc(UInt128,x) % Int128, x)
end

#@ base/float.jl:449-449
unsafe_trunc(::Type{UInt128}, x::Float16) = unsafe_trunc(UInt128, Float32(x))

#@ base/float.jl:450-450
unsafe_trunc(::Type{Int128}, x::Float16) = unsafe_trunc(Int128, Float32(x))

#@ base/float.jl:454-454
round(::Type{Signed},   x::IEEEFloat, r::RoundingMode) = round(Int, x, r)

#@ base/float.jl:455-455
round(::Type{Unsigned}, x::IEEEFloat, r::RoundingMode) = round(UInt, x, r)

#@ base/float.jl:456-456
round(::Type{Integer},  x::IEEEFloat, r::RoundingMode) = round(Int, x, r)

#@ base/float.jl:477-477
promote_rule(::Type{Float32}, ::Type{Float16}) = Float32

#@ base/float.jl:478-478
promote_rule(::Type{Float64}, ::Type{Float16}) = Float64

#@ base/float.jl:479-479
promote_rule(::Type{Float64}, ::Type{Float32}) = Float64

#@ base/float.jl:481-481
widen(::Type{Float16}) = Float32

#@ base/float.jl:482-482
widen(::Type{Float32}) = Float64

#@ base/float.jl:485-485
-(x::IEEEFloat) = neg_float(x)

#@ base/float.jl:487-487
+(x::T, y::T) where {T<:IEEEFloat} = add_float(x, y)

#@ base/float.jl:488-488
-(x::T, y::T) where {T<:IEEEFloat} = sub_float(x, y)

#@ base/float.jl:489-489
*(x::T, y::T) where {T<:IEEEFloat} = mul_float(x, y)

#@ base/float.jl:490-490
/(x::T, y::T) where {T<:IEEEFloat} = div_float(x, y)

#@ base/float.jl:492-492
muladd(x::T, y::T, z::T) where {T<:IEEEFloat} = muladd_float(x, y, z)

#@ base/float.jl:498-500
function unbiased_exponent(x::T) where {T<:IEEEFloat}
    return (reinterpret(Unsigned, x) & exponent_mask(T)) >> significand_bits(T)
end

#@ base/float.jl:502-506
function explicit_mantissa_noinfnan(x::T) where {T<:IEEEFloat}
    m = mantissa(x)
    issubnormal(x) || (m |= significand_mask(T) + uinttype(T)(1))
    return m
end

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
