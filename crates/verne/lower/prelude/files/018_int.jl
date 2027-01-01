# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/int.jl:10-10
const BitSigned32_types      = (Int8, Int16, Int32)

#@ base/int.jl:11-11
const BitUnsigned32_types    = (UInt8, UInt16, UInt32)

#@ base/int.jl:12-12
const BitInteger32_types     = (BitSigned32_types..., BitUnsigned32_types...)

#@ base/int.jl:14-14
const BitSigned64_types      = (BitSigned32_types..., Int64)

#@ base/int.jl:15-15
const BitUnsigned64_types    = (BitUnsigned32_types..., UInt64)

#@ base/int.jl:16-16
const BitInteger64_types     = (BitSigned64_types..., BitUnsigned64_types...)

#@ base/int.jl:18-18
const BitSigned_types        = (BitSigned64_types..., Int128)

#@ base/int.jl:19-19
const BitUnsigned_types      = (BitUnsigned64_types..., UInt128)

#@ base/int.jl:20-20
const BitInteger_types       = (BitSigned_types..., BitUnsigned_types...)

#@ base/int.jl:22-22
const BitSignedSmall_types   = Int === Int64 ? ( Int8,  Int16,  Int32) : ( Int8,  Int16)

#@ base/int.jl:23-23
const BitUnsignedSmall_types = Int === Int64 ? (UInt8, UInt16, UInt32) : (UInt8, UInt16)

#@ base/int.jl:24-24
const BitIntegerSmall_types  = (BitSignedSmall_types..., BitUnsignedSmall_types...)

#@ base/int.jl:26-26
const BitSigned32      = Union{BitSigned32_types...}

#@ base/int.jl:27-27
const BitUnsigned32    = Union{BitUnsigned32_types...}

#@ base/int.jl:28-28
const BitInteger32     = Union{BitInteger32_types...}

#@ base/int.jl:30-30
const BitSigned64      = Union{BitSigned64_types...}

#@ base/int.jl:31-31
const BitUnsigned64    = Union{BitUnsigned64_types...}

#@ base/int.jl:32-32
const BitInteger64     = Union{BitInteger64_types...}

#@ base/int.jl:34-34
const BitSigned        = Union{BitSigned_types...}

#@ base/int.jl:35-35
const BitUnsigned      = Union{BitUnsigned_types...}

#@ base/int.jl:36-36
const BitInteger       = Union{BitInteger_types...}

#@ base/int.jl:38-38
const BitSignedSmall   = Union{BitSignedSmall_types...}

#@ base/int.jl:39-39
const BitUnsignedSmall = Union{BitUnsignedSmall_types...}

#@ base/int.jl:40-40
const BitIntegerSmall  = Union{BitIntegerSmall_types...}

#@ base/int.jl:42-42
const BitSigned64T     = Union{Type{Int8}, Type{Int16}, Type{Int32}, Type{Int64}}

#@ base/int.jl:43-43
const BitUnsigned64T   = Union{Type{UInt8}, Type{UInt16}, Type{UInt32}, Type{UInt64}}

#@ base/int.jl:45-45
const BitIntegerType = Union{map(T->Type{T}, BitInteger_types)...}

#@ base/int.jl:73-73
signed(::Type{Bool}) = Int

#@ base/int.jl:74-74
signed(::Type{UInt8}) = Int8

#@ base/int.jl:75-75
signed(::Type{UInt16}) = Int16

#@ base/int.jl:76-76
signed(::Type{UInt32}) = Int32

#@ base/int.jl:77-77
signed(::Type{UInt64}) = Int64

#@ base/int.jl:78-78
signed(::Type{UInt128}) = Int128

#@ base/int.jl:79-79
signed(::Type{T}) where {T<:Signed} = T

#@ base/int.jl:80-80
signed(::Type{Union{}}, slurp...) = throw(MethodError(signed, (Union{}, slurp...)))

#@ base/int.jl:84-84
(<)(x::T, y::T) where {T<:BitSigned}  = slt_int(x, y)

#@ base/int.jl:86-86
(-)(x::BitInteger)                    = neg_int(x)

#@ base/int.jl:87-87
(-)(x::T, y::T) where {T<:BitInteger} = sub_int(x, y)

#@ base/int.jl:88-88
(+)(x::T, y::T) where {T<:BitInteger} = add_int(x, y)

#@ base/int.jl:89-89
(*)(x::T, y::T) where {T<:BitInteger} = mul_int(x, y)

#@ base/int.jl:91-91
(-%)(x::BitInteger)                    = neg_int(x)

#@ base/int.jl:92-92
(-%)(x::T, y::T) where {T<:BitInteger} = sub_int(x, y)

#@ base/int.jl:93-93
(+%)(x::T, y::T) where {T<:BitInteger} = add_int(x, y)

#@ base/int.jl:94-94
(*%)(x::T, y::T) where {T<:BitInteger} = mul_int(x, y)

#@ base/int.jl:96-96
negate(x) = -x

#@ base/int.jl:97-97
negate(x::Unsigned) = -convert(Signed, x)

#@ base/int.jl:100-100
inv(x::Integer) = float(one(x)) / float(x)

#@ base/int.jl:101-101
(/)(x::T, y::T) where {T<:Integer} = float(x) / float(y)

#@ base/int.jl:103-103
(/)(x::BitInteger, y::BitInteger) = float(x) / float(y)

#@ base/int.jl:123-125
function mul_hi(a::T, b::T) where {T<:Integer}
    ((widen(a)*b) >>> Base.top_set_bit(-1 % T)) % T
end

#@ base/int.jl:127-135
function mul_hi(a::UInt128, b::UInt128)
    shift = sizeof(a)*4
    mask = typemax(UInt128) >> shift
    a1, a2 = a >>> shift, a & mask
    b1, b2 = b >>> shift, b & mask
    a1b1, a1b2, a2b1, a2b2 = a1*b1, a1*b2, a2*b1, a2*b2
    carry = ((a1b2 & mask) + (a2b1 & mask) + (a2b2 >>> shift)) >>> shift
    a1b1 + (a1b2 >>> shift) + (a2b1 >>> shift) + carry
end

#@ base/int.jl:137-141
function mul_hi(a::Int128, b::Int128)
    shift = sizeof(a)*8 - 1
    t1, t2 = (a >> shift) & b % UInt128, (b >> shift) & a % UInt128
    (mul_hi(a % UInt128, b % UInt128) -% t1 -% t2) % Int128
end

#@ base/int.jl:160-160
isodd(n::Number) = isreal(n) && isodd(real(n))

#@ base/int.jl:161-161
isodd(n::Real) = isinteger(n) && !iszero(rem(Integer(n), 2))

#@ base/int.jl:180-180
iseven(n::Number) = isreal(n) && iseven(real(n))

#@ base/int.jl:181-181
iseven(n::Real) = isinteger(n) && iszero(rem(Integer(n), 2))

#@ base/int.jl:183-183
signbit(x::Integer) = x < 0

#@ base/int.jl:184-184
signbit(x::Unsigned) = false

#@ base/int.jl:186-186
isnegative(x::Unsigned) = false

#@ base/int.jl:188-188
flipsign(x::T, y::T) where {T<:BitSigned} = flipsign_int(x, y)

#@ base/int.jl:189-189
flipsign(x::BitSigned, y::BitSigned) = flipsign_int(promote(x, y)...) % typeof(x)

#@ base/int.jl:191-191
flipsign(x::Signed, y::Float16) = flipsign(x, bitcast(Int16, y))

#@ base/int.jl:192-192
flipsign(x::Signed, y::Float32) = flipsign(x, bitcast(Int32, y))

#@ base/int.jl:193-193
flipsign(x::Signed, y::Float64) = flipsign(x, bitcast(Int64, y))

#@ base/int.jl:194-194
flipsign(x::Signed, y::Real)    = flipsign(x, -oftype(x, signbit(y)))

#@ base/int.jl:196-196
copysign(x::Signed, y::Signed)  = flipsign(x, x ⊻ y)

#@ base/int.jl:197-197
copysign(x::Signed, y::Float16) = copysign(x, bitcast(Int16, y))

#@ base/int.jl:198-198
copysign(x::Signed, y::Float32) = copysign(x, bitcast(Int32, y))

#@ base/int.jl:199-199
copysign(x::Signed, y::Float64) = copysign(x, bitcast(Int64, y))

#@ base/int.jl:200-200
copysign(x::Signed, y::Real)    = copysign(x, -oftype(x, signbit(y)))

#@ base/int.jl:231-231
function abs end

#@ base/int.jl:233-233
abs(x::Unsigned) = x

#@ base/int.jl:234-234
abs(x::Signed) = flipsign(x,x)

#@ base/int.jl:236-236
~(n::Integer) = -n-1

#@ base/int.jl:261-261
unsigned(x) = x % typeof(convert(Unsigned, zero(x)))

#@ base/int.jl:262-262
unsigned(x::BitSigned) = reinterpret(typeof(convert(Unsigned, zero(x))), x)

#@ base/int.jl:266-266
maybe_unsigned(x::BitSigned) = unsigned(x)

#@ base/int.jl:267-267
maybe_unsigned(x::Integer) = x # this is necessary to avoid calling unsigned on BigInt

#@ base/int.jl:277-277
signed(x) = x % typeof(convert(Signed, zero(x)))

#@ base/int.jl:278-278
signed(x::BitUnsigned) = reinterpret(typeof(convert(Signed, zero(x))), x)

#@ base/int.jl:280-280
div(x::BitSigned, y::Unsigned) = flipsign(signed(div(unsigned(abs(x)), y)), x)

#@ base/int.jl:281-281
div(x::Unsigned, y::BitSigned) = unsigned(flipsign(signed(div(x, unsigned(abs(y)))), y))

#@ base/int.jl:283-283
rem(x::BitSigned, y::Unsigned) = flipsign(signed(rem(unsigned(abs(x)), y)), x)

#@ base/int.jl:284-284
rem(x::Unsigned, y::BitSigned) = rem(x, unsigned(abs(y)))

#@ base/int.jl:286-289
function divrem(x::BitSigned, y::Unsigned)
    q, r = divrem(unsigned(abs(x)), y)
    flipsign(signed(q), x), flipsign(signed(r), x)
end

#@ base/int.jl:291-294
function divrem(x::Unsigned, y::BitSigned)
    q, r = divrem(x, unsigned(abs(y)))
    unsigned(flipsign(signed(q), y)), r
end

#@ base/int.jl:336-339
function mod(x::T, y::T) where T<:Integer
    y == -1 && return T(0)   # avoid potential overflow in fld
    return x - fld(x, y) * y
end

#@ base/int.jl:342-345
function mod(x::T, y::T) where T<:BitSigned
    r = rem(x, y)
    return r + ifelse(signbit(r ⊻ y) & (r != 0), y, zero(T))
end

#@ base/int.jl:346-350
function mod(x::BitSigned, y::Unsigned)
    remval = rem(x, y) # correct iff  remval>=0
    # the addition re-wraps the negative remainder into the unsigned domain
    return unsigned(remval +% (remval<zero(remval))*y)
end

#@ base/int.jl:351-354
function mod(x::Unsigned, y::Signed)
    remval =  signed(rem(x, y)) #remval>0 so correct iff y>0 or remval==0
    return remval + (!iszero(remval) && y<zero(y))*y
end

#@ base/int.jl:355-355
mod(x::T, y::T) where {T<:Unsigned} = rem(x, y)

#@ base/int.jl:359-359
div(x::T, y::T) where {T<:BitSigned64} = checked_sdiv_int(x, y)

#@ base/int.jl:360-360
rem(x::T, y::T) where {T<:BitSigned64} = checked_srem_int(x, y)

#@ base/int.jl:361-361
div(x::T, y::T) where {T<:BitUnsigned64} = checked_udiv_int(x, y)

#@ base/int.jl:362-362
rem(x::T, y::T) where {T<:BitUnsigned64} = checked_urem_int(x, y)

#@ base/int.jl:385-385
(~)(x::BitInteger)             = not_int(x)

#@ base/int.jl:411-411
(&)(x::T, y::T) where {T<:BitInteger} = and_int(x, y)

#@ base/int.jl:436-436
(|)(x::T, y::T) where {T<:BitInteger} = or_int(x, y)

#@ base/int.jl:437-437
xor(x::T, y::T) where {T<:BitInteger} = xor_int(x, y)

#@ base/int.jl:461-461
bswap(x::Union{Int8, UInt8, Bool}) = x

#@ base/int.jl:462-463
bswap(x::Union{Int16, UInt16, Int32, UInt32, Int64, UInt64, Int128, UInt128}) =
    bswap_int(x)

#@ base/int.jl:479-479
count_ones(x::BitInteger) = (ctpop_int(x) % Int)::Int

#@ base/int.jl:492-492
leading_zeros(x::BitInteger) = (ctlz_int(x) % Int)::Int

#@ base/int.jl:505-505
trailing_zeros(x::BitInteger) = (cttz_int(x) % Int)::Int

#@ base/int.jl:521-521
count_zeros(x::Integer) = count_ones(~x)

#@ base/int.jl:534-534
leading_ones(x::Integer) = leading_zeros(~x)

#@ base/int.jl:547-547
trailing_ones(x::Integer) = trailing_zeros(~x)

#@ base/int.jl:573-573
top_set_bit(x::BitInteger) = 8sizeof(x) - leading_zeros(x)

#@ base/int.jl:577-577
(< )(x::T, y::T) where {T<:BitUnsigned} = ult_int(x, y)
