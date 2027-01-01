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

#@ base/int.jl:42-42
const BitSigned64T     = Union{Type{Int8}, Type{Int16}, Type{Int32}, Type{Int64}}

#@ base/int.jl:43-43
const BitUnsigned64T   = Union{Type{UInt8}, Type{UInt16}, Type{UInt32}, Type{UInt64}}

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

#@ base/int.jl:96-96
negate(x) = -x

#@ base/int.jl:97-97
negate(x::Unsigned) = -convert(Signed, x)

#@ base/int.jl:100-100
inv(x::Integer) = float(one(x)) / float(x)

#@ base/int.jl:101-101
(/)(x::T, y::T) where {T<:Integer} = float(x) / float(y)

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

#@ base/int.jl:267-267
maybe_unsigned(x::Integer) = x # this is necessary to avoid calling unsigned on BigInt

#@ base/int.jl:277-277
signed(x) = x % typeof(convert(Signed, zero(x)))

#@ base/int.jl:336-339
function mod(x::T, y::T) where T<:Integer
    y == -1 && return T(0)   # avoid potential overflow in fld
    return x - fld(x, y) * y
end

#@ base/int.jl:351-354
function mod(x::Unsigned, y::Signed)
    remval =  signed(rem(x, y)) #remval>0 so correct iff y>0 or remval==0
    return remval + (!iszero(remval) && y<zero(y))*y
end

#@ base/int.jl:355-355
mod(x::T, y::T) where {T<:Unsigned} = rem(x, y)

#@ base/int.jl:461-461
bswap(x::Union{Int8, UInt8, Bool}) = x

#@ base/int.jl:462-463
bswap(x::Union{Int16, UInt16, Int32, UInt32, Int64, UInt64, Int128, UInt128}) =
    bswap_int(x)

#@ base/int.jl:521-521
count_zeros(x::Integer) = count_ones(~x)

#@ base/int.jl:534-534
leading_ones(x::Integer) = leading_zeros(~x)

#@ base/int.jl:547-547
trailing_ones(x::Integer) = trailing_zeros(~x)

#@ base/int.jl:622-638 made 625
rem(x::Int16, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 625
rem(x::Int32, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 625
rem(x::Int64, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 625
rem(x::Int128, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 635
rem(x::UInt8, ::Type{Int8}) = bitcast(Int8, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt16, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt32, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt64, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt128, ::Type{Int8}) = trunc_int(Int8, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{Int8}) = convert(Int8, x)

#@ base/int.jl:622-638 made 630
rem(x::Int8, ::Type{Int16}) = sext_int(Int16, x)

#@ base/int.jl:622-638 made 625
rem(x::Int32, ::Type{Int16}) = trunc_int(Int16, x)

#@ base/int.jl:622-638 made 625
rem(x::Int64, ::Type{Int16}) = trunc_int(Int16, x)

#@ base/int.jl:622-638 made 625
rem(x::Int128, ::Type{Int16}) = trunc_int(Int16, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt8, ::Type{Int16}) = convert(Int16, x)

#@ base/int.jl:622-638 made 635
rem(x::UInt16, ::Type{Int16}) = bitcast(Int16, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt32, ::Type{Int16}) = trunc_int(Int16, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt64, ::Type{Int16}) = trunc_int(Int16, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt128, ::Type{Int16}) = trunc_int(Int16, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{Int16}) = convert(Int16, x)

#@ base/int.jl:622-638 made 630
rem(x::Int8, ::Type{Int32}) = sext_int(Int32, x)

#@ base/int.jl:622-638 made 630
rem(x::Int16, ::Type{Int32}) = sext_int(Int32, x)

#@ base/int.jl:622-638 made 625
rem(x::Int64, ::Type{Int32}) = trunc_int(Int32, x)

#@ base/int.jl:622-638 made 625
rem(x::Int128, ::Type{Int32}) = trunc_int(Int32, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt8, ::Type{Int32}) = convert(Int32, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt16, ::Type{Int32}) = convert(Int32, x)

#@ base/int.jl:622-638 made 635
rem(x::UInt32, ::Type{Int32}) = bitcast(Int32, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt64, ::Type{Int32}) = trunc_int(Int32, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt128, ::Type{Int32}) = trunc_int(Int32, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{Int32}) = convert(Int32, x)

#@ base/int.jl:622-638 made 630
rem(x::Int8, ::Type{Int64}) = sext_int(Int64, x)

#@ base/int.jl:622-638 made 630
rem(x::Int16, ::Type{Int64}) = sext_int(Int64, x)

#@ base/int.jl:622-638 made 630
rem(x::Int32, ::Type{Int64}) = sext_int(Int64, x)

#@ base/int.jl:622-638 made 625
rem(x::Int128, ::Type{Int64}) = trunc_int(Int64, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt8, ::Type{Int64}) = convert(Int64, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt16, ::Type{Int64}) = convert(Int64, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt32, ::Type{Int64}) = convert(Int64, x)

#@ base/int.jl:622-638 made 635
rem(x::UInt64, ::Type{Int64}) = bitcast(Int64, x)

#@ base/int.jl:622-638 made 625
rem(x::UInt128, ::Type{Int64}) = trunc_int(Int64, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{Int64}) = convert(Int64, x)

#@ base/int.jl:622-638 made 630
rem(x::Int8, ::Type{Int128}) = sext_int(Int128, x)

#@ base/int.jl:622-638 made 630
rem(x::Int16, ::Type{Int128}) = sext_int(Int128, x)

#@ base/int.jl:622-638 made 630
rem(x::Int32, ::Type{Int128}) = sext_int(Int128, x)

#@ base/int.jl:622-638 made 630
rem(x::Int64, ::Type{Int128}) = sext_int(Int128, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt8, ::Type{Int128}) = convert(Int128, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt16, ::Type{Int128}) = convert(Int128, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt32, ::Type{Int128}) = convert(Int128, x)

#@ base/int.jl:622-638 made 632
rem(x::UInt64, ::Type{Int128}) = convert(Int128, x)

#@ base/int.jl:622-638 made 635
rem(x::UInt128, ::Type{Int128}) = bitcast(Int128, x)

#@ base/int.jl:622-638 made 627
rem(x::Bool, ::Type{Int128}) = convert(Int128, x)

#@ base/int.jl:622-638 made 635
rem(x::Int8, ::Type{UInt8}) = bitcast(UInt8, x)

#@ base/int.jl:622-638 made 625
rem(x::Int16, ::Type{UInt8}) = trunc_int(UInt8, x)

#@ base/int.jl:622-638 made 625
rem(x::Int32, ::Type{UInt8}) = trunc_int(UInt8, x)
