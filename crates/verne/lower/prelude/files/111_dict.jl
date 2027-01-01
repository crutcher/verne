# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/dict.jl:28-28
const global maxallowedprobe = 16

#@ base/dict.jl:29-29
const global maxprobeshift   = 6

#@ base/dict.jl:120-120
empty(a::AbstractDict, ::Type{K}, ::Type{V}) where {K, V} = Dict{K, V}()

#@ base/dict.jl:123-123
_shorthash7(hsh::UInt) = (hsh >> (8sizeof(UInt)-7))%UInt8 | 0x80

#@ base/dict.jl:128-133
function hashindex(key, sz::Integer)
    sz = Int(sz)::Int
    hsh = hash(key)::UInt
    idx = ((hsh % Int) & (sz-1)) + 1
    return idx, _shorthash7(hsh)
end

#@ base/dict.jl:890-890
_similar_for(c::AbstractDict, ::Type{Pair{K,V}}, itr, isz, len) where {K, V} = empty(c, K, V)

#@ base/dict.jl:891-892
_similar_for(c::AbstractDict, ::Type{T}, itr, isz, len) where {T} =
    throw(ArgumentError("for AbstractDicts, similar requires an element type of Pair;\n  if calling map, consider a comprehension instead"))
