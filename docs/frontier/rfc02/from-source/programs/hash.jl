# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0318 is one program asking for hash.
# which on the original calls selected hashing.jl:40.

# base/hashing.jl:3
const HASH_SEED = UInt == UInt64 ? 0xbdd89aa982704029 : 0xeabe9406

# base/hashing.jl:55-61
hash_mix_linear(x::Union{UInt64, UInt32}, h::UInt) = 3 *% h -% x
function hash_finalizer(x::UInt64)
    x ⊻= (x >> 32)
    x *%= 0x63652a4cd374b267
    x ⊻= (x >> 33)
    return x
end

# base/hashing.jl:63
hash_64_64(data::UInt64) = hash_finalizer(data)

# base/hashing.jl:68
    const hash_uint64 = hash_64_64

# base/hashing.jl:40
hash(data::Any) = hash(data, HASH_SEED)

# base/hashing.jl:75-76
# In Main, bitcast → Core.Intrinsics.bitcast.
hash(x::UInt64, h::UInt) = hash_uint64(hash_mix_linear(x, h))
hash(x::Int64, h::UInt) = hash(Core.Intrinsics.bitcast(UInt64, x), h)

# Calls
println(hash(0))
println(hash(1))
println(hash(-1))
println(hash(2))
println(hash(-7))
println(hash(42))
println(hash(typemin(Int)))
println(hash(typemax(Int)))
