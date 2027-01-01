# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/hashing.jl:3-3
const HASH_SEED = UInt == UInt64 ? 0xbdd89aa982704029 : 0xeabe9406

#@ base/hashing.jl:4-9
const HASH_SECRET = (
    0x2d358dccaa6c78a5,
    0x8bb84b93962eacc9,
    0x4b33a62ed433d4a3,
    0xaaaaaaaaaaaaaaaa,
)

#@ base/hashing.jl:40-40
hash(data::Any) = hash(data, HASH_SEED)

#@ base/hashing.jl:44-44 signature
_jl_type_hash(T::Type) = Core._unheld_body()

#@ base/hashing.jl:45-45
hash(T::Type, h::UInt) = hash(_jl_type_hash(T), h)

#@ base/hashing.jl:46-46
hash(@nospecialize(data), h::UInt) = hash(objectid(data), h)

#@ base/hashing.jl:48-51
function mul_parts(a::UInt64, b::UInt64)
    p = widemul(a, b)
    return (p >> 64) % UInt64, p % UInt64
end

#@ base/hashing.jl:52-52
hash_mix(a::UInt64, b::UInt64) = ⊻(mul_parts(a, b)...)

#@ base/hashing.jl:55-55
hash_mix_linear(x::Union{UInt64, UInt32}, h::UInt) = 3 *% h -% x

#@ base/hashing.jl:56-61
function hash_finalizer(x::UInt64)
    x ⊻= (x >> 32)
    x *%= 0x63652a4cd374b267
    x ⊻= (x >> 33)
    return x
end

#@ base/hashing.jl:63-63
hash_64_64(data::UInt64) = hash_finalizer(data)

#@ base/hashing.jl:64-64
hash_64_32(data::UInt64) = hash_64_64(data) % UInt32

#@ base/hashing.jl:65-65
hash_32_32(data::UInt32) = hash_64_32(UInt64(data))

#@ base/hashing.jl:67-73
if UInt === UInt64
    const hash_uint64 = hash_64_64
    const hash_uint = hash_64_64
else
    const hash_uint64 = hash_64_32
    const hash_uint = hash_32_32
end

#@ base/hashing.jl:75-75
hash(x::UInt64, h::UInt) = hash_uint64(hash_mix_linear(x, h))

#@ base/hashing.jl:76-76
hash(x::Int64, h::UInt) = hash(bitcast(UInt64, x), h)

#@ base/hashing.jl:77-77
hash(x::Union{Bool, Int8, UInt8, Int16, UInt16, Int32, UInt32}, h::UInt) = hash(Int64(x), h)

#@ base/hashing.jl:80-90
struct IntegerCodeUnits{T<:Integer} <: AbstractVector{UInt8}
    uvalue::T
    num_bytes::Int

    function IntegerCodeUnits(x::T) where {T<:Integer}
        # Calculate number of bytes needed (always pad to full byte)
        u = abs(x)
        num_bytes = max(cld(top_set_bit(u), 8), 1)
        return new{T}(u, num_bytes)
    end
end

#@ base/hashing.jl:91-91
size(units::IntegerCodeUnits) = (units.num_bytes,)

#@ base/hashing.jl:92-92
length(units::IntegerCodeUnits) = units.num_bytes

#@ base/hashing.jl:93-93
@inline getindex(units::IntegerCodeUnits, i::Int) = (units.uvalue >>> (8 * (i - 1))) % UInt8

#@ base/hashing.jl:94-94
@inline load_le_array(::Type{UInt64}, units::IntegerCodeUnits, idx) = (units.uvalue >>> (8 * (idx - 1))) % UInt64

#@ base/hashing.jl:95-95
@inline load_le_array(::Type{UInt32}, units::IntegerCodeUnits, idx) = (units.uvalue >>> (8 * (idx - 1))) % UInt32

#@ base/hashing.jl:99-99
codeunits(x::Integer) = IntegerCodeUnits(x)

#@ base/hashing.jl:102-104
struct UTF8Units{T<:AbstractString}
    string::T
end

#@ base/hashing.jl:106-106
utf8units(s::AbstractString) = codeunit(s) <: UInt8 ? codeunits(s) : UTF8Units(s)

#@ base/hashing.jl:109-121
function iterate(units::UTF8Units)
    char_result = iterate(units.string)
    char_result === nothing && return nothing
    char, char_state = char_result

    # Decode char to UTF-8 bytes (similar to the write function)
    u = bswap(reinterpret(UInt32, char))

    # Return first byte and set up state for remaining bytes
    first_byte = u % UInt8
    remaining_bytes = u >> 8
    return first_byte, (char_state, remaining_bytes)
end

#@ base/hashing.jl:123-145
function iterate(units::UTF8Units, state)
    char_state, remaining_bytes = state
    # If we have more bytes from current char, return next byte
    if remaining_bytes != 0
        byte = remaining_bytes % UInt8
        new_remaining = remaining_bytes >> 8
        return byte, (char_state, new_remaining)
    end

    # Move to next char
    char_result = iterate(units.string, char_state)
    char_result === nothing && return nothing
    char, new_char_state = char_result

    # Decode new char to UTF-8 bytes
    u = bswap(reinterpret(UInt32, char))

    # Return first byte and set up state for remaining bytes
    first_byte = u % UInt8
    remaining_bytes = u >> 8

    return first_byte, (new_char_state, remaining_bytes)
end

#@ base/hashing.jl:147-147
hash_integer(x::Integer, h::UInt) = _hash_integer(x, UInt64(h)) % UInt

#@ base/hashing.jl:165-181
function hash(x::Float64, h::UInt)
    # see comments on trunc and hash(Real, UInt)
    if typemin(Int64) <= x < typemax(Int64)
        xi = fptosi(Int64, x)
        if isequal(xi, x)
            return hash(xi, h)
        end
    elseif typemin(UInt64) <= x < typemax(UInt64)
        xu = fptoui(UInt64, x)
        if isequal(xu, x)
            return hash(xu, h)
        end
    elseif isnan(x)
        return hx_NaN ⊻ h # NaN does not have a stable bit pattern
    end
    return hash(bitcast(UInt64, x), h)
end

#@ base/hashing.jl:183-183
hash(x::Float32, h::UInt) = hash(Float64(x), h)

#@ base/hashing.jl:185-196
function hash(x::Float16, h::UInt)
    # see comments on trunc and hash(Real, UInt)
    if isfinite(x) # all finite Float16 fit in Int64
        xi = fptosi(Int64, x)
        if isequal(xi, x)
            return hash(xi, h)
        end
    elseif isnan(x)
        return hx_NaN ⊻ h # NaN does not have a stable bit pattern
    end
    return hash(bitcast(UInt64, Float64(x)), h)
end

#@ base/hashing.jl:199-259
function hash(x::Real, h::UInt)
    # decompose x as num*2^pow/den
    _num, _pow, _den = decompose(x)
    # promote Bool to Int8 for trailing_zeros and widen
    num = _num isa Bool ? Int8(_num) : _num
    den = _den isa Bool ? Int8(_den) : _den

    # handle special values
    num == 0 && den == 0 && return hash(NaN, h)
    num == 0 && return hash(ifelse(den > 0, 0.0, -0.0), h)
    den == 0 && return hash(ifelse(num > 0, Inf, -Inf), h)

    # normalize decomposition: num*2^pow/den with den odd, and num odd once shifted by num_z.
    # num is shifted lazily, so that the generic path below can fold the shift into one operation.
    num_z::Int = trailing_zeros(num)
    den_z::Int = trailing_zeros(den)
    # effective pow for hashing purposes is defined as pow%Int64
    pow::Int64 = _pow%Int64 +% num_z%Int64 -% den_z%Int64
    den >>= den_z
    num_signbit = signbit(num)
    den_signbit = signbit(den)
    x_signbit = num_signbit ⊻ den_signbit
    # The sign is not normalized: num may be unsigned, and negating a BigInt allocates.
    # hash_integer folds the sign in as `seed ⊻= (x < 0)`, so do the same for the sign of den below.
    # If the real can be represented as an Int64, UInt64, or Float64, hash as those types.
    # To be an Integer the denominator must be 1 and the power must be non-negative.
    if den == 1 || den == -1
        num_sig_dig = exponent(num) + 1 - num_z
        # 2^-1074 is the minimum Float64 so if the power is smaller, not a Float64
        if -1074 <= pow
            if 0 <= pow # if pow is non-negative, it is an integer
                # Int64 and UInt64 hash by their 64-bit pattern, so compute the pattern of
                # num*2^pow modulo 2^64. It is exact when the value fits in Int64 or UInt64.
                if pow <= 64 - x_signbit - num_sig_dig
                    unum = (num >> num_z) % UInt64
                    return hash(ifelse(den_signbit, -unum, unum) << Int(pow), h)
                end
            end # typemin(Int64) handled by Float64 case
            # 2^1024 is the maximum Float64 so if the power is greater, not a Float64
            # Float64s have 53 mantissa bits (including implicit bit)
            if pow <= 1024 - num_sig_dig && num_sig_dig <= 53
                fnum = Float64((num >> num_z) % Int64) # exact: abs(num >> num_z) has at most 53 bits here
                return hash(ldexp(ifelse(den_signbit, -fnum, fnum), Int(pow)), h)
            end
        end
    else
        h = hash_integer(den, h ⊻ den_signbit)
    end
    # handle generic rational values
    h = hash_integer(pow, h) ⊻ den_signbit

    # trimming only whole bytes of trailing zeros simplifies greatly
    # some specializations for memory-backed bitintegers
    net_shift = num_z - ((pow > 0) ? Int(pow % 8) : 0)
    h = if net_shift < 0
        hash_integer(widen(num) << (-net_shift), h)
    else
        hash_integer(num >> net_shift, h)
    end
    return h
end

#@ base/hashing.jl:274-278
function hash(x::Expr, h::UInt)
    h = hash(x.head, h ⊻ (UInt === UInt64 ? 0x83c7900696d26dc6 : 0x469d72af))
    # Hint that `x.args::Vector{Any}` is mostly Expr, Symbol, and LineNumberNode.
    hash_shaped(x.args, h ⊻ hash_abstractarray_seed, (Val{Expr}(), Val{Symbol}(), Val{LineNumberNode}()))
end

#@ base/hashing.jl:296-296
hash(x::Symbol) = objectid(x)

#@ base/hashing.jl:298-298
const hashgr_seed = 0xe19bede84d316c06 % UInt

#@ base/hashing.jl:299-299
const hashps_seed = 0xee5c84c1439961a8 % UInt

#@ base/hashing.jl:310-311
load_le(::Type{T}, ptr::Ptr{UInt8}, i, align::Int=1) where {T <: Union{UInt32, UInt64}} =
    pointerref(convert(Ptr{T}, ptr + i - 1), 1, align)

#@ base/hashing.jl:392-402
@inline function load_le_array(::Type{UInt64}, arr::AbstractArray{UInt8}, idx)
    # n.b. for whatever reason, writing this as a loop ensures LLVM
    # optimizations (particular SROA) don't make a disaster of this code
    # early on so it can actually emit the optimal result
    result = zero(UInt64)
    for i in 0:7
        byte = @inbounds arr[idx + i]
        result |= UInt64(byte) << (8 * i)
    end
    return result
end

#@ base/hashing.jl:404-411
@inline function load_le_array(::Type{UInt32}, arr::AbstractArray{UInt8}, idx)
    result = zero(UInt32)
    for i in 0:3
        byte = @inbounds arr[idx + i]
        result |= UInt32(byte) << (8 * i)
    end
    return result
end
