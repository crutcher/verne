# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/char.jl:55-55
@constprop :aggressive AbstractChar(x::Number) = Char(x)

#@ base/char.jl:71-78
function ncodeunits(c::Char)
    u = reinterpret(UInt32, c)
    # We care about how many trailing bytes are all zero
    # subtract that from the total number of bytes
    n_nonzero_bytes = sizeof(UInt32) - div(trailing_zeros(u), 0x8)
    # Take care of '\0', which has an all-zero bitpattern
    n_nonzero_bytes + iszero(u)
end

#@ base/char.jl:98-98
function codepoint end

#@ base/char.jl:100-100
@constprop :aggressive codepoint(c::Char) = UInt32(c)

#@ base/char.jl:102-104
struct InvalidCharError{T<:AbstractChar} <: Exception
    char::T
end

#@ base/char.jl:105-107
struct CodePointError{T<:Integer} <: Exception
    code::T
end

#@ base/char.jl:108-108
@noinline throw_invalid_char(c::AbstractChar) = throw(InvalidCharError(c))

#@ base/char.jl:109-109
@noinline throw_code_point_err(u::Integer) = throw(CodePointError(u))

#@ base/char.jl:111-117
function ismalformed(c::Char)
    u = bitcast(UInt32, c)
    l1 = leading_ones(u) << 3
    t0 = trailing_zeros(u) & 56
    (l1 == 8) | (l1 + t0 > 32) |
    (((u & 0x00c0c0c0) ⊻ 0x00808080) >> t0 != 0)
end

#@ base/char.jl:119-119
@inline is_overlong_enc(u::UInt32) = (u >> 25 == 0x60) | (u >> 21 == 0x0704) | (u >> 20 == 0x0f08)

#@ base/char.jl:121-124
function isoverlong(c::Char)
    u = bitcast(UInt32, c)
    is_overlong_enc(u)
end

#@ base/char.jl:146-146
ismalformed(c::AbstractChar) = false

#@ base/char.jl:156-156
isoverlong(c::AbstractChar) = false

#@ base/char.jl:158-171
@constprop :aggressive function UInt32(c::Char)
    # TODO: use optimized inline LLVM
    u = bitcast(UInt32, c)
    u < 0x80000000 && return u >> 24
    l1 = leading_ones(u)
    t0 = trailing_zeros(u) & 56
    (l1 == 1) | (8l1 + t0 > 32) |
    (((u & 0x00c0c0c0) ⊻ 0x00808080) >> t0 != 0) &&
        throw_invalid_char(c)
    u &= 0xffffffff >> l1
    u >>= t0
    ((u & 0x0000007f) >> 0) | ((u & 0x00007f00) >> 2) |
    ((u & 0x007f0000) >> 4) | ((u & 0x7f000000) >> 6)
end

#@ base/char.jl:183-183
unsafe_codepoint(c::AbstractChar) = UInt32(c)::UInt32

#@ base/char.jl:184-192
@constprop :aggressive @assume_effects :nothrow :foldable function unsafe_codepoint(c::Char)
    u = bitcast(UInt32, c)
    u < 0x80000000 && return u >> 24
    l1 = leading_ones(u)
    t0 = trailing_zeros(u) & 56
    u &= 0xffffffff >> l1
    u >>= t0
    return ((u & 0x0000007f) >> 0) | ((u & 0x00007f00) >> 2) | ((u & 0x007f0000) >> 4) | ((u & 0x7f000000) >> 6)
end

#@ base/char.jl:207-207
function decode_overlong end

#@ base/char.jl:209-209
@constprop :aggressive decode_overlong(c::AbstractChar) = codepoint(c)

#@ base/char.jl:211-220
@constprop :aggressive function Char(u::UInt32)
    u < 0x80 && return bitcast(Char, u << 24)
    u < 0x00200000 || throw_code_point_err(u)
    c = ((u << 0) & 0x0000003f) | ((u << 2) & 0x00003f00) |
        ((u << 4) & 0x003f0000) | ((u << 6) & 0x3f000000)
    c = u < 0x00000800 ? (c << 16) | 0xc0800000 :
        u < 0x00010000 ? (c << 08) | 0xe0808000 :
                         (c << 00) | 0xf0808080
    bitcast(Char, c)
end

#@ base/char.jl:222-222
@constprop :aggressive @noinline UInt32_cold(c::Char) = UInt32(c)

#@ base/char.jl:228-228
@constprop :aggressive @noinline Char_cold(b::UInt32) = Char(b)

#@ base/char.jl:229-231
@constprop :aggressive function Char(b::Union{Int8,UInt8})
    0 ≤ b ≤ 0x7f ? bitcast(Char, (b % UInt32) << 24) : Char_cold(UInt32(b))
end

#@ base/char.jl:233-233
convert(::Type{AbstractChar}, x::Number) = Char(x) # default to Char

#@ base/char.jl:234-234
convert(::Type{T}, x::Number) where {T<:AbstractChar} = T(x)::T

#@ base/char.jl:235-235
convert(::Type{T}, x::AbstractChar) where {T<:Number} = T(x)::T

#@ base/char.jl:236-236
convert(::Type{T}, c::AbstractChar) where {T<:AbstractChar} = T(c)::T

#@ base/char.jl:237-237
convert(::Type{T}, c::T) where {T<:AbstractChar} = c

#@ base/char.jl:239-239
rem(x::AbstractChar, ::Type{T}) where {T<:Number} = rem(codepoint(x), T)

#@ base/char.jl:241-241
typemax(::Type{Char}) = bitcast(Char, typemax(UInt32))

#@ base/char.jl:242-242
typemin(::Type{Char}) = bitcast(Char, typemin(UInt32))

#@ base/char.jl:244-244
size(c::AbstractChar) = ()

#@ base/char.jl:245-245
size(c::AbstractChar, d::Integer) = d < 1 ? throw(BoundsError()) : 1

#@ base/char.jl:246-246
ndims(c::AbstractChar) = 0

#@ base/char.jl:247-247
ndims(::Type{<:AbstractChar}) = 0

#@ base/char.jl:248-248
length(c::AbstractChar) = 1

#@ base/char.jl:249-249
IteratorSize(::Type{<:AbstractChar}) = HasShape{0}()

#@ base/char.jl:250-250
firstindex(c::AbstractChar) = 1

#@ base/char.jl:251-251
lastindex(c::AbstractChar) = 1

#@ base/char.jl:252-252
getindex(c::AbstractChar) = c

#@ base/char.jl:253-253
getindex(c::AbstractChar, i::Integer) = i == 1 ? c : throw(BoundsError())

#@ base/char.jl:254-254
getindex(c::AbstractChar, I::Integer...) = all(x -> x == 1, I) ? c : throw(BoundsError())

#@ base/char.jl:255-255
first(c::AbstractChar) = c

#@ base/char.jl:256-256
last(c::AbstractChar) = c

#@ base/char.jl:257-257
eltype(::Type{T}) where {T<:AbstractChar} = T

#@ base/char.jl:259-259
iterate(c::AbstractChar, done=false) = done ? nothing : (c, true)

#@ base/char.jl:260-260
isempty(c::AbstractChar) = false

#@ base/char.jl:261-261
in(x::AbstractChar, y::AbstractChar) = x == y

#@ base/char.jl:263-263
==(x::Char, y::Char) = bitcast(UInt32, x) == bitcast(UInt32, y)

#@ base/char.jl:264-264
isless(x::Char, y::Char) = bitcast(UInt32, x) < bitcast(UInt32, y)

#@ base/char.jl:265-266
hash(x::Char, h::UInt) =
    hash_finalizer(((bitcast(UInt32, x) +% UInt64(0xd4d64234)) << 32) ⊻ UInt64(h)) % UInt

#@ base/char.jl:269-269
isless(x::AbstractChar, y::AbstractChar) = isless(Char(x)::Char, Char(y)::Char)

#@ base/char.jl:270-270
==(x::AbstractChar, y::AbstractChar) = Char(x)::Char == Char(y)::Char

#@ base/char.jl:271-271
hash(x::AbstractChar, h::UInt) = hash(Char(x)::Char, h)

#@ base/char.jl:272-272
widen(::Type{T}) where {T<:AbstractChar} = T

#@ base/char.jl:274-274
@inline -%(x::AbstractChar, y::AbstractChar) = Int(x) -% Int(y)

#@ base/char.jl:275-275
@inline -(x::AbstractChar, y::AbstractChar) = Int(x) - Int(y)

#@ base/char.jl:276-285
@inline function -%(x::T, y::Integer) where {T<:AbstractChar}
    if x isa Char
        u = Int32((bitcast(UInt32, x) >> 24) % Int8)
        if u >= 0 # inline the runtime fast path
            z = u - y
            return 0 <= z < 0x80 ? bitcast(Char, (z % UInt32) << 24) : Char(UInt32(z))
        end
    end
    return T(Int32(x) - Int32(y))
end

#@ base/char.jl:286-295
@inline function +%(x::T, y::Integer) where {T<:AbstractChar}
    if x isa Char
        u = Int32((bitcast(UInt32, x) >> 24) % Int8)
        if u >= 0 # inline the runtime fast path
            z = u + y
            return 0 <= z < 0x80 ? bitcast(Char, (z % UInt32) << 24) : Char(UInt32(z))
        end
    end
    return T(Int32(x) + Int32(y))
end

#@ base/char.jl:296-296
@inline +%(x::Integer, y::AbstractChar) = y + x

#@ base/char.jl:298-298
-(x::AbstractChar, y::Integer) = x -% y

#@ base/char.jl:299-299
+(x::AbstractChar, y::Integer) = x +% y

#@ base/char.jl:300-300
+(x::Integer, y::AbstractChar) = x +% y
