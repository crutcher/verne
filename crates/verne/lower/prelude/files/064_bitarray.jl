# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/bitarray.jl:1535-1545
function _findnext_int(testf::Function, B::BitArray, start::Int)
    f0::Bool = testf(false)
    f1::Bool = testf(true)
    !f0 && f1 && return findnext(B, start)
    f0 && !f1 && return findnextnot(B, start)

    start > 0 || throw(BoundsError(B, start))
    start > length(B) && return nothing
    f0 && f1 && return start
    return nothing # last case: !f0 && !f1
end

#@ base/bitarray.jl:1548-1564
function unsafe_bitfindprev(Bc::Vector{UInt64}, start::Int)
    chunk_start = _div64(start-1)+1
    mask = _msk_end(start)

    @inbounds begin
        if Bc[chunk_start] & mask != 0
            return (chunk_start-1) << 6 + (top_set_bit(Bc[chunk_start] & mask))
        end

        for i = (chunk_start-1):-1:1
            if Bc[i] != 0
                return (i-1) << 6 + (top_set_bit(Bc[i]))
            end
        end
    end
    return nothing
end

#@ base/bitarray.jl:1567-1572
function findprev(B::BitArray, start::Integer)
    start = Int(start)
    start > 0 || return nothing
    start > length(B) && throw(BoundsError(B, start))
    unsafe_bitfindprev(B.chunks, start)
end

#@ base/bitarray.jl:1574-1596
function findprevnot(B::BitArray, start::Int)
    start = Int(start)
    start > 0 || return nothing
    start > length(B) && throw(BoundsError(B, start))

    Bc = B.chunks

    chunk_start = _div64(start-1)+1
    mask = ~_msk_end(start)

    @inbounds begin
        if Bc[chunk_start] | mask != _msk64
            return (chunk_start-1) << 6 + (64 - leading_ones(Bc[chunk_start] | mask))
        end

        for i = chunk_start-1:-1:1
            if Bc[i] != _msk64
                return (i-1) << 6 + (64 - leading_ones(Bc[i]))
            end
        end
    end
    return nothing
end

#@ base/bitarray.jl:1597-1597
findlastnot(B::BitArray) = findprevnot(B, length(B))

#@ base/bitarray.jl:1610-1610
findprev(testf::Function, B::BitArray, start::Integer) = _findprev_int(testf, B, Int(start))

#@ base/bitarray.jl:1611-1621
function _findprev_int(testf::Function, B::BitArray, start::Int)
    f0::Bool = testf(false)
    f1::Bool = testf(true)
    !f0 && f1 && return findprev(B, start)
    f0 && !f1 && return findprevnot(B, start)

    start > 0 || return nothing
    start > length(B) && throw(BoundsError(B, start))
    f0 && f1 && return start
    return nothing # last case: !f0 && !f1
end

#@ base/bitarray.jl:1624-1635
function findmax(a::BitArray)
    isempty(a) && throw(ArgumentError("BitArray must be non-empty"))
    m, mi = false, 1
    ti = 1
    ac = a.chunks
    for i = 1:length(ac)
        @inbounds k = trailing_zeros(ac[i])
        ti += k
        k == 64 || return (true, @inbounds keys(a)[ti])
    end
    return m, @inbounds keys(a)[mi]
end

#@ base/bitarray.jl:1637-1652
function findmin(a::BitArray)
    isempty(a) && throw(ArgumentError("BitArray must be non-empty"))
    m, mi = true, 1
    ti = 1
    ac = a.chunks
    for i = 1:length(ac)-1
        @inbounds k = trailing_ones(ac[i])
        ti += k
        k == 64 || return (false, @inbounds keys(a)[ti])
    end
    l = Base._mod64(length(a)-1) + 1
    @inbounds k = trailing_ones(ac[end] & Base._msk_end(l))
    ti += k
    k == l || return (false, @inbounds keys(a)[ti])
    return (m, @inbounds keys(a)[mi])
end

#@ base/bitarray.jl:1656-1662
function allindices!(I, B::BitArray)
    ind = first(keys(B))
    for k = 1:length(B)
        I[k] = ind
        ind = nextind(B, ind)
    end
end

#@ base/bitarray.jl:1665-1667
function allindices!(I, B::BitVector)
    I[:] .= 1:length(B)
end

#@ base/bitarray.jl:1670-1676
function allindices!(I, B::BitMatrix)
    k = 1
    for c = 1:size(B,2), r = 1:size(B,1)
        I[k] = CartesianIndex(r, c)
        k += 1
    end
end

#@ base/bitarray.jl:1678-1678
@inline _overflowind(i1, irest::Tuple{}, size) = (i1, irest)

#@ base/bitarray.jl:1679-1687
@inline function _overflowind(i1, irest, size)
    i2 = irest[1]
    while i1 > size[1]
        i1 -= size[1]
        i2 += 1
    end
    i2, irest = _overflowind(i2, tail(irest), tail(size))
    return (i1, (i2, irest...))
end

#@ base/bitarray.jl:1689-1689
@inline _toind(i1, irest::Tuple{}) = i1

#@ base/bitarray.jl:1690-1690
@inline _toind(i1, irest) = CartesianIndex(i1, irest...)

#@ base/bitarray.jl:1692-1718
function findall(B::BitArray)
    nnzB = count(B)
    I = Vector{eltype(keys(B))}(undef, nnzB)
    nnzB == 0 && return I
    nnzB == length(B) && (allindices!(I, B); return I)
    Bc = B.chunks
    Bs = size(B)
    Bi = i1 = i = 1
    irest = ntuple(one, ndims(B) - 1)
    c = Bc[1]
    @inbounds while true
        while c == 0
            Bi == length(Bc) && return I
            i1 += 64
            Bi += 1
            c = Bc[Bi]
        end

        tz = trailing_zeros(c)
        c = _blsr(c)

        i1, irest = _overflowind(i1 + tz, irest, Bs)
        I[i] = _toind(i1, irest)
        i += 1
        i1 -= tz
    end
end

#@ base/bitarray.jl:1721-1721
findall(::typeof(!iszero), B::BitArray) = findall(B)

#@ base/bitarray.jl:1725-1725
_sum(A::BitArray, dims)    = reduce(+, A, dims=dims)

#@ base/bitarray.jl:1726-1726
_sum(B::BitArray, ::Colon) = count(B)

#@ base/bitarray.jl:1728-1738
function all(B::BitArray)
    isempty(B) && return true
    Bc = B.chunks
    @inbounds begin
        for i = 1:length(Bc)-1
            Bc[i] == _msk64 || return false
        end
        Bc[end] == _msk_end(B) || return false
    end
    return true
end

#@ base/bitarray.jl:1740-1749
function any(B::BitArray)
    isempty(B) && return false
    Bc = B.chunks
    @inbounds begin
        for i = 1:length(Bc)
            Bc[i] == 0 || return true
        end
    end
    return false
end

#@ base/bitarray.jl:1751-1751
minimum(B::BitArray) = isempty(B) ? throw(ArgumentError("argument must be non-empty")) : all(B)

#@ base/bitarray.jl:1752-1752
maximum(B::BitArray) = isempty(B) ? throw(ArgumentError("argument must be non-empty")) : any(B)

#@ base/bitarray.jl:1760-1760
map(::Union{typeof(~), typeof(!)}, A::BitArray) = bit_map!(~, similar(A), A)

#@ base/bitarray.jl:1761-1761
map(::typeof(zero), A::BitArray) = fill!(similar(A), false)

#@ base/bitarray.jl:1762-1762
map(::typeof(one), A::BitArray) = fill!(similar(A), true)

#@ base/bitarray.jl:1763-1763
map(::typeof(identity), A::BitArray) = copy(A)

#@ base/bitarray.jl:1765-1765
map!(::Union{typeof(~), typeof(!)}, dest::BitArray, A::BitArray) = bit_map!(~, dest, A)

#@ base/bitarray.jl:1766-1766
map!(::typeof(zero), dest::BitArray, A::BitArray) = bit_map_constant!(dest, A, false)

#@ base/bitarray.jl:1767-1767
map!(::typeof(one), dest::BitArray, A::BitArray) = bit_map_constant!(dest, A, true)

#@ base/bitarray.jl:1768-1768
map!(::typeof(identity), dest::BitArray, A::BitArray) = copyto!(dest, A)

#@ base/bitarray.jl:1770-1782 made 1780
map(::Union{typeof(&), typeof(*), typeof(min)}, A::BitArray, B::BitArray) = bit_map(&, A, B)

#@ base/bitarray.jl:1770-1782 made 1781
map!(::Union{typeof(&), typeof(*), typeof(min)}, dest::BitArray, A::BitArray, B::BitArray) = bit_map!(&, dest, A, B)

#@ base/bitarray.jl:1770-1782 made 1780
map(::Union{typeof(|), typeof(max)}, A::BitArray, B::BitArray) = bit_map(|, A, B)

#@ base/bitarray.jl:1770-1782 made 1781
map!(::Union{typeof(|), typeof(max)}, dest::BitArray, A::BitArray, B::BitArray) = bit_map!(|, dest, A, B)

#@ base/bitarray.jl:1770-1782 made 1780
map(::Union{typeof(xor), typeof(!=)}, A::BitArray, B::BitArray) = bit_map(xor, A, B)

#@ base/bitarray.jl:1770-1782 made 1781
map!(::Union{typeof(xor), typeof(!=)}, dest::BitArray, A::BitArray, B::BitArray) = bit_map!(xor, dest, A, B)

#@ base/bitarray.jl:1770-1782 made 1780
map(::typeof(nand), A::BitArray, B::BitArray) = bit_map(nand, A, B)

#@ base/bitarray.jl:1770-1782 made 1781
map!(::typeof(nand), dest::BitArray, A::BitArray, B::BitArray) = bit_map!(nand, dest, A, B)

#@ base/bitarray.jl:1770-1782 made 1780
map(::typeof(nor), A::BitArray, B::BitArray) = bit_map(nor, A, B)

#@ base/bitarray.jl:1770-1782 made 1781
map!(::typeof(nor), dest::BitArray, A::BitArray, B::BitArray) = bit_map!(nor, dest, A, B)

#@ base/bitarray.jl:1770-1782 made 1780
map(::Union{typeof(>=), typeof(^)}, A::BitArray, B::BitArray) = bit_map(((p, q)->p | ~q), A, B)

#@ base/bitarray.jl:1770-1782 made 1781
map!(::Union{typeof(>=), typeof(^)}, dest::BitArray, A::BitArray, B::BitArray) = bit_map!(((p, q)->p | ~q), dest, A, B)

#@ base/bitarray.jl:1770-1782 made 1780
map(::typeof(<=), A::BitArray, B::BitArray) = bit_map(((p, q)->~p | q), A, B)

#@ base/bitarray.jl:1770-1782 made 1781
map!(::typeof(<=), dest::BitArray, A::BitArray, B::BitArray) = bit_map!(((p, q)->~p | q), dest, A, B)

#@ base/bitarray.jl:1770-1782 made 1780
map(::typeof(==), A::BitArray, B::BitArray) = bit_map(((p, q)->~(xor(p, q))), A, B)

#@ base/bitarray.jl:1770-1782 made 1781
map!(::typeof(==), dest::BitArray, A::BitArray, B::BitArray) = bit_map!(((p, q)->~(xor(p, q))), dest, A, B)

#@ base/bitarray.jl:1770-1782 made 1780
map(::typeof(<), A::BitArray, B::BitArray) = bit_map(((p, q)->~p & q), A, B)

#@ base/bitarray.jl:1770-1782 made 1781
map!(::typeof(<), dest::BitArray, A::BitArray, B::BitArray) = bit_map!(((p, q)->~p & q), dest, A, B)

#@ base/bitarray.jl:1770-1782 made 1780
map(::typeof(>), A::BitArray, B::BitArray) = bit_map(((p, q)->p & ~q), A, B)

#@ base/bitarray.jl:1770-1782 made 1781
map!(::typeof(>), dest::BitArray, A::BitArray, B::BitArray) = bit_map!(((p, q)->p & ~q), dest, A, B)

#@ base/bitarray.jl:1787-1791
function bit_map(f::F, A::BitArray, B::BitArray) where F
    AB = zip(A, B)
    dest = similar(BitArray, _similar_shape(AB, IteratorSize(AB)))
    bit_map!(f, dest, A, B)
end
