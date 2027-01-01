# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/float.jl:243-256 made 252
(::Type{Float64})(x::UInt32) = uitofp(Float64, x)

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

#@ base/float.jl:265-283
function Float64(x::UInt128)
    if x < UInt128(1) << 104 # Can fit it in two 52 bits mantissas
        low_exp = 0x1p52
        high_exp = 0x1p104
        low_bits = (x % UInt64) & Base.significand_mask(Float64)
        low_value = reinterpret(Float64, reinterpret(UInt64, low_exp) | low_bits) - low_exp
        high_bits = ((x >> 52) % UInt64)
        high_value = reinterpret(Float64, reinterpret(UInt64, high_exp) | high_bits) - high_exp
        low_value + high_value
    else # Large enough that low bits only affect rounding, pack low bits
        low_exp = 0x1p76
        high_exp = 0x1p128
        low_bits = ((x >> 12) % UInt64) >> 12 | (x % UInt64) & 0xFFFFFF
        low_value = reinterpret(Float64, reinterpret(UInt64, low_exp) | low_bits) - low_exp
        high_bits = ((x >> 76) % UInt64)
        high_value = reinterpret(Float64, reinterpret(UInt64, high_exp) | high_bits) - high_exp
        low_value + high_value
    end
end

#@ base/float.jl:285-305
function Float64(x::Int128)
    sign_bit = ((x >> 127) % UInt64) << 63
    ux = uabs(x)
    if ux < UInt128(1) << 104 # Can fit it in two 52 bits mantissas
        low_exp = 0x1p52
        high_exp = 0x1p104
        low_bits = (ux % UInt64) & Base.significand_mask(Float64)
        low_value = reinterpret(Float64, reinterpret(UInt64, low_exp) | low_bits) - low_exp
        high_bits = ((ux >> 52) % UInt64)
        high_value = reinterpret(Float64, reinterpret(UInt64, high_exp) | high_bits) - high_exp
        reinterpret(Float64, sign_bit | reinterpret(UInt64, low_value + high_value))
    else # Large enough that low bits only affect rounding, pack low bits
        low_exp = 0x1p76
        high_exp = 0x1p128
        low_bits = ((ux >> 12) % UInt64) >> 12 | (ux % UInt64) & 0xFFFFFF
        low_value = reinterpret(Float64, reinterpret(UInt64, low_exp) | low_bits) - low_exp
        high_bits = ((ux >> 76) % UInt64)
        high_value = reinterpret(Float64, reinterpret(UInt64, high_exp) | high_bits) - high_exp
        reinterpret(Float64, sign_bit | reinterpret(UInt64, low_value + high_value))
    end
end

#@ base/float.jl:307-319
function Float32(x::UInt128)
    x == 0 && return 0f0
    n = top_set_bit(x) # ndigits0z(x,2)
    if n <= 24
        y = ((x % UInt32) << (24-n)) & 0x007f_ffff
    else
        y = ((x >> (n-25)) % UInt32) & 0x00ff_ffff # keep 1 extra bit
        y = (y+one(UInt32))>>1 # round, ties up (extra leading bit in case of next exponent)
        y &= ~UInt32(trailing_zeros(x) == (n-25)) # fix last bit to round to even
    end
    d = ((n+126) % UInt32) << 23
    reinterpret(Float32, d + y)
end

#@ base/float.jl:321-335
function Float32(x::Int128)
    x == 0 && return 0f0
    s = ((x >>> 96) % UInt32) & 0x8000_0000 # sign bit
    x = abs(x) % UInt128
    n = top_set_bit(x) # ndigits0z(x,2)
    if n <= 24
        y = ((x % UInt32) << (24-n)) & 0x007f_ffff
    else
        y = ((x >> (n-25)) % UInt32) & 0x00ff_ffff # keep 1 extra bit
        y = (y+one(UInt32))>>1 # round, ties up (extra leading bit in case of next exponent)
        y &= ~UInt32(trailing_zeros(x) == (n-25)) # fix last bit to round to even
    end
    d = ((n+126) % UInt32) << 23
    reinterpret(Float32, s | d + y)
end

#@ base/float.jl:338-338
Float16(x::UInt128) = convert(Float16, Float64(x))

#@ base/float.jl:339-339
Float16(x::Int128)  = convert(Float16, Float64(x))

#@ base/float.jl:341-341
Float16(x::Float32) = fptrunc(Float16, x)

#@ base/float.jl:342-342
Float16(x::Float64) = fptrunc(Float16, x)

#@ base/float.jl:343-343
Float32(x::Float64) = fptrunc(Float32, x)

#@ base/float.jl:345-345
Float32(x::Float16) = fpext(Float32, x)

#@ base/float.jl:346-346
Float64(x::Float32) = fpext(Float64, x)

#@ base/float.jl:347-347
Float64(x::Float16) = fpext(Float64, x)

#@ base/float.jl:350-350
AbstractFloat(x::Union{Bool, BitInteger}) = Float64(x)

#@ base/float.jl:352-352
Bool(x::Float16) = x==0 ? false : x==1 ? true : throw(InexactError(:Bool, Bool, x))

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

#@ base/float.jl:458-458
round(x::IEEEFloat, ::RoundingMode{:ToZero})  = trunc_llvm(x)

#@ base/float.jl:459-459
round(x::IEEEFloat, ::RoundingMode{:Down})    = floor_llvm(x)

#@ base/float.jl:460-460
round(x::IEEEFloat, ::RoundingMode{:Up})      = ceil_llvm(x)

#@ base/float.jl:461-461
round(x::IEEEFloat, ::RoundingMode{:Nearest}) = rint_llvm(x)

#@ base/float.jl:463-463
rounds_up(x, ::RoundingMode{:Down}) = false

#@ base/float.jl:464-464
rounds_up(x, ::RoundingMode{:Up}) = true

#@ base/float.jl:465-465
rounds_up(x, ::RoundingMode{:ToZero}) = signbit(x)

#@ base/float.jl:466-466
rounds_up(x, ::RoundingMode{:FromZero}) = !signbit(x)

#@ base/float.jl:467-474
function _round_convert(::Type{T}, x_integer, x, r::Union{RoundingMode{:ToZero}, RoundingMode{:FromZero}, RoundingMode{:Up}, RoundingMode{:Down}}) where {T<:AbstractFloat}
    x_t = convert(T, x_integer)
    if rounds_up(x, r)
        x_t < x ? nextfloat(x_t) : x_t
    else
        x_t > x ? prevfloat(x_t) : x_t
    end
end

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
