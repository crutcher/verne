# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/bitset.jl:324-324
@inline in(n::Integer, s::BitSet) = _is_convertible_Int(n) ? in(Int(n), s) : false

#@ base/bitset.jl:326-333
function iterate(s::BitSet, (word, idx) = (CHK0, 0))
    while word == 0
        idx == length(s.bits) && return nothing
        idx += 1
        word = @inbounds s.bits[idx]
    end
    trailing_zeros(word) + (idx - 1 + s.offset) << 6, (_blsr(word), idx)
end

#@ base/bitset.jl:335-336
@noinline _throw_bitset_notempty_error() =
    throw(ArgumentError("collection must be non-empty"))

#@ base/bitset.jl:338-341
function first(s::BitSet)
    idx = _bits_findnext(s.bits, 0)
    idx == -1 ? _throw_bitset_notempty_error() : idx + intoffset(s)
end

#@ base/bitset.jl:343-346
function last(s::BitSet)
    idx = _bits_findprev(s.bits, (length(s.bits) << 6) - 1)
    idx == -1 ? _throw_bitset_notempty_error() : idx + intoffset(s)
end

#@ base/bitset.jl:348-348
length(s::BitSet) = bitcount(s.bits) # = mapreduce(count_ones, +, s.bits; init=0)

#@ base/bitset.jl:361-366
function _check0(a::Vector{UInt64}, b::Int, e::Int)
    @inbounds for i in b:e
        a[i] == CHK0 || return false
    end
    true
end

#@ base/bitset.jl:368-400 signature
function ==(s1::BitSet, s2::BitSet)
    Core._unheld_body()
end

#@ base/bitset.jl:402-412
function issubset(a::BitSet, b::BitSet)
    n = length(a.bits)
    shift = b.offset - a.offset
    i, j = shift, shift + length(b.bits)

    f(a, b) = a == a & b
    return (
        all(@inbounds iszero(a.bits[i]) for i in 1:min(n, i)) &&
        all(@inbounds f(a.bits[i], b.bits[i - shift]) for i in max(1, i+1):min(n, j)) &&
        all(@inbounds iszero(a.bits[i]) for i in max(1, j+1):n))
end

#@ base/bitset.jl:413-413
⊊(a::BitSet, b::BitSet) = a <= b && a != b

#@ base/bitset.jl:416-416
minimum(s::BitSet) = first(s)

#@ base/bitset.jl:417-417
maximum(s::BitSet) = last(s)

#@ base/bitset.jl:418-418
extrema(s::BitSet) = (first(s), last(s))

#@ base/bitset.jl:419-419
issorted(s::BitSet) = true
