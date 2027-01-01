# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/hashing.jl:493-496
@inline function concat_shift(low::UInt64, high::UInt64, shift_bytes::UInt8)
    shift_bits = (shift_bytes * 0x8) & 0x3f
    return (low >> shift_bits) | (high << (0x40 - shift_bits))
end

#@ base/hashing.jl:498-507 signature
function read_uint64_from_uint8_iter(iter, state)
    Core._unheld_body()
end

#@ base/hashing.jl:509-521 signature
function read_uint64_from_uint8_iter(iter)
    Core._unheld_body()
end

#@ base/hashing.jl:663-664
hash(data::AbstractString, h::UInt) =
    hash_bytes(utf8units(data), UInt64(h), HASH_SECRET) % UInt

#@ base/hashing.jl:666-668
@assume_effects :total hash(data::String, h::UInt) =
    GC.@preserve data hash_bytes(
        pointer(data), sizeof(data), UInt64(h), HASH_SECRET, Val(sizeof(Int))) % UInt
