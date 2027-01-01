# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/float.jl:3-3
const IEEEFloat = Union{Float16, Float32, Float64}

#@ base/float.jl:100-100
reinterpret(::Type{Unsigned}, x::Float64) = reinterpret(UInt64, x)

#@ base/float.jl:101-101
reinterpret(::Type{Unsigned}, x::Float32) = reinterpret(UInt32, x)

#@ base/float.jl:102-102
reinterpret(::Type{Unsigned}, x::Float16) = reinterpret(UInt16, x)

#@ base/float.jl:103-103
reinterpret(::Type{Signed}, x::Float64) = reinterpret(Int64, x)

#@ base/float.jl:104-104
reinterpret(::Type{Signed}, x::Float32) = reinterpret(Int32, x)

#@ base/float.jl:105-105
reinterpret(::Type{Signed}, x::Float16) = reinterpret(Int16, x)

#@ base/float.jl:107-107
sign_mask(::Type{Float64}) =        0x8000_0000_0000_0000

#@ base/float.jl:108-108
exponent_mask(::Type{Float64}) =    0x7ff0_0000_0000_0000

#@ base/float.jl:109-109
exponent_one(::Type{Float64}) =     0x3ff0_0000_0000_0000

#@ base/float.jl:110-110
exponent_half(::Type{Float64}) =    0x3fe0_0000_0000_0000

#@ base/float.jl:111-111
significand_mask(::Type{Float64}) = 0x000f_ffff_ffff_ffff

#@ base/float.jl:113-113
sign_mask(::Type{Float32}) =        0x8000_0000

#@ base/float.jl:114-114
exponent_mask(::Type{Float32}) =    0x7f80_0000

#@ base/float.jl:115-115
exponent_one(::Type{Float32}) =     0x3f80_0000

#@ base/float.jl:116-116
exponent_half(::Type{Float32}) =    0x3f00_0000

#@ base/float.jl:117-117
significand_mask(::Type{Float32}) = 0x007f_ffff

#@ base/float.jl:119-119
sign_mask(::Type{Float16}) =        0x8000

#@ base/float.jl:120-120
exponent_mask(::Type{Float16}) =    0x7c00

#@ base/float.jl:121-121
exponent_one(::Type{Float16}) =     0x3c00

#@ base/float.jl:122-122
exponent_half(::Type{Float16}) =    0x3800

#@ base/float.jl:123-123
significand_mask(::Type{Float16}) = 0x03ff

#@ base/float.jl:125-125
mantissa(x::T) where {T} = reinterpret(Unsigned, x) & significand_mask(T)

#@ base/float.jl:127-138 made 131
significand_bits(::Type{Float16}) = 10

#@ base/float.jl:127-138 made 132
exponent_bits(::Type{Float16}) = 5

#@ base/float.jl:127-138 made 133
exponent_bias(::Type{Float16}) = 15

#@ base/float.jl:127-138 made 135
exponent_max(::Type{Float16}) = 15

#@ base/float.jl:127-138 made 137
exponent_raw_max(::Type{Float16}) = 31

#@ base/float.jl:127-138 made 131
significand_bits(::Type{Float32}) = 23

#@ base/float.jl:127-138 made 132
exponent_bits(::Type{Float32}) = 8

#@ base/float.jl:127-138 made 133
exponent_bias(::Type{Float32}) = 127

#@ base/float.jl:127-138 made 135
exponent_max(::Type{Float32}) = 127

#@ base/float.jl:127-138 made 137
exponent_raw_max(::Type{Float32}) = 255

#@ base/float.jl:127-138 made 131
significand_bits(::Type{Float64}) = 52

#@ base/float.jl:127-138 made 132
exponent_bits(::Type{Float64}) = 11

#@ base/float.jl:127-138 made 133
exponent_bias(::Type{Float64}) = 1023

#@ base/float.jl:127-138 made 135
exponent_max(::Type{Float64}) = 1023

#@ base/float.jl:127-138 made 137
exponent_raw_max(::Type{Float64}) = 2047

#@ base/float.jl:154-154
function exponent_max end

#@ base/float.jl:162-162
function exponent_raw_max end

#@ base/float.jl:167-167
ieee754_exponent_min(::Type{T}) where {T<:IEEEFloat} = Int(1 - exponent_max(T))::Int

#@ base/float.jl:169-169
exponent_min(T::Union{Type{Float16},Type{Float32},Type{Float64}}) = ieee754_exponent_min(T)

#@ base/float.jl:171-181
function ieee754_representation(
    ::Type{F}, sign_bit::Bool, exponent_field::Integer, significand_field::Integer
) where {F<:IEEEFloat}
    T = uinttype(F)
    ret::T = sign_bit
    ret <<= exponent_bits(F)
    ret |= exponent_field
    ret <<= significand_bits(F)
    ret |= significand_field
    return ret
end

#@ base/float.jl:184-188
function ieee754_representation(
    ::Type{F}, sign_bit::Bool, ::Val{:omega}
) where {F<:IEEEFloat}
    ieee754_representation(F, sign_bit, exponent_raw_max(F) - 1, significand_mask(F))
end

#@ base/float.jl:191-195
function ieee754_representation(
    ::Type{F}, sign_bit::Bool, significand_field::Integer, ::Val{:nan}
) where {F<:IEEEFloat}
    ieee754_representation(F, sign_bit, exponent_raw_max(F), significand_field)
end

#@ base/float.jl:198-202
function ieee754_representation(
    ::Type{F}, sign_bit::Bool, ::Val{:nan}
) where {F<:IEEEFloat}
    ieee754_representation(F, sign_bit, one(uinttype(F)) << (significand_bits(F) - 1), Val(:nan))
end

#@ base/float.jl:205-209
function ieee754_representation(
    ::Type{F}, sign_bit::Bool, ::Val{:inf}
) where {F<:IEEEFloat}
    ieee754_representation(F, sign_bit, false, Val(:nan))
end

#@ base/float.jl:212-216
function ieee754_representation(
    ::Type{F}, sign_bit::Bool, significand_field::Integer, ::Val{:subnormal}
) where {F<:IEEEFloat}
    ieee754_representation(F, sign_bit, false, significand_field)
end

#@ base/float.jl:219-223
function ieee754_representation(
    ::Type{F}, sign_bit::Bool, ::Val{:zero}
) where {F<:IEEEFloat}
    ieee754_representation(F, sign_bit, false, Val(:subnormal))
end

#@ base/float.jl:235-235
uabs(x::Integer) = abs(x)

#@ base/float.jl:243-256 made 246
(::Type{Float16})(x::Int8) = sitofp(Float16, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float16}, ::Type{Int8}) = Float16

#@ base/float.jl:243-256 made 246
(::Type{Float16})(x::Int16) = sitofp(Float16, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float16}, ::Type{Int16}) = Float16

#@ base/float.jl:243-256 made 246
(::Type{Float16})(x::Int32) = sitofp(Float16, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float16}, ::Type{Int32}) = Float16

#@ base/float.jl:243-256 made 246
(::Type{Float16})(x::Int64) = sitofp(Float16, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float16}, ::Type{Int64}) = Float16

#@ base/float.jl:243-256 made 252
(::Type{Float16})(x::Bool) = uitofp(Float16, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float16}, ::Type{Bool}) = Float16

#@ base/float.jl:243-256 made 252
(::Type{Float16})(x::UInt8) = uitofp(Float16, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float16}, ::Type{UInt8}) = Float16

#@ base/float.jl:243-256 made 252
(::Type{Float16})(x::UInt16) = uitofp(Float16, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float16}, ::Type{UInt16}) = Float16

#@ base/float.jl:243-256 made 252
(::Type{Float16})(x::UInt32) = uitofp(Float16, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float16}, ::Type{UInt32}) = Float16

#@ base/float.jl:243-256 made 252
(::Type{Float16})(x::UInt64) = uitofp(Float16, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float16}, ::Type{UInt64}) = Float16

#@ base/float.jl:243-256 made 246
(::Type{Float32})(x::Int8) = sitofp(Float32, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float32}, ::Type{Int8}) = Float32

#@ base/float.jl:243-256 made 246
(::Type{Float32})(x::Int16) = sitofp(Float32, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float32}, ::Type{Int16}) = Float32

#@ base/float.jl:243-256 made 246
(::Type{Float32})(x::Int32) = sitofp(Float32, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float32}, ::Type{Int32}) = Float32

#@ base/float.jl:243-256 made 246
(::Type{Float32})(x::Int64) = sitofp(Float32, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float32}, ::Type{Int64}) = Float32

#@ base/float.jl:243-256 made 252
(::Type{Float32})(x::Bool) = uitofp(Float32, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float32}, ::Type{Bool}) = Float32

#@ base/float.jl:243-256 made 252
(::Type{Float32})(x::UInt8) = uitofp(Float32, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float32}, ::Type{UInt8}) = Float32

#@ base/float.jl:243-256 made 252
(::Type{Float32})(x::UInt16) = uitofp(Float32, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float32}, ::Type{UInt16}) = Float32

#@ base/float.jl:243-256 made 252
(::Type{Float32})(x::UInt32) = uitofp(Float32, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float32}, ::Type{UInt32}) = Float32

#@ base/float.jl:243-256 made 252
(::Type{Float32})(x::UInt64) = uitofp(Float32, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float32}, ::Type{UInt64}) = Float32

#@ base/float.jl:243-256 made 246
(::Type{Float64})(x::Int8) = sitofp(Float64, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float64}, ::Type{Int8}) = Float64

#@ base/float.jl:243-256 made 246
(::Type{Float64})(x::Int16) = sitofp(Float64, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float64}, ::Type{Int16}) = Float64

#@ base/float.jl:243-256 made 246
(::Type{Float64})(x::Int32) = sitofp(Float64, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float64}, ::Type{Int32}) = Float64

#@ base/float.jl:243-256 made 246
(::Type{Float64})(x::Int64) = sitofp(Float64, x)

#@ base/float.jl:243-256 made 247
promote_rule(::Type{Float64}, ::Type{Int64}) = Float64

#@ base/float.jl:243-256 made 252
(::Type{Float64})(x::Bool) = uitofp(Float64, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float64}, ::Type{Bool}) = Float64

#@ base/float.jl:243-256 made 252
(::Type{Float64})(x::UInt8) = uitofp(Float64, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float64}, ::Type{UInt8}) = Float64

#@ base/float.jl:243-256 made 252
(::Type{Float64})(x::UInt16) = uitofp(Float64, x)

#@ base/float.jl:243-256 made 253
promote_rule(::Type{Float64}, ::Type{UInt16}) = Float64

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
