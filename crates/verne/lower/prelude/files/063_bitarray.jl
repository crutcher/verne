# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/bitarray.jl:1148-1175
function (-)(B::BitArray)
    A = zeros(Int, size(B))
    l = length(B)
    l == 0 && return A
    Bc = B.chunks
    ind = 1
    for i = 1:length(Bc)-1
        u = UInt64(1)
        c = Bc[i]
        for _ = 1:64
            if c & u != 0
                A[ind] = -1
            end
            ind += 1
            u <<= 1
        end
    end
    u = UInt64(1)
    c = Bc[end]
    for _ = 0:_mod64(l-1)
        if c & u != 0
            A[ind] = -1
        end
        ind += 1
        u <<= 1
    end
    return A
end

#@ base/bitarray.jl:1179-1193 made 1180
function +(A::BitArray, B::BitArray)
    r = Array{Int}(undef, promote_shape(size(A), size(B)))
    (ay, by) = (iterate(A), iterate(B))
    ri = 1
    while ay !== nothing
        @inbounds r[ri] = ay[1] + by[1]
        ri += 1
        (ay, by) = (iterate(A, ay[2]), iterate(B, by[2]))
    end
    return r
end

#@ base/bitarray.jl:1179-1193 made 1180
function -(A::BitArray, B::BitArray)
    r = Array{Int}(undef, promote_shape(size(A), size(B)))
    (ay, by) = (iterate(A), iterate(B))
    ri = 1
    while ay !== nothing
        @inbounds r[ri] = ay[1] - by[1]
        ri += 1
        (ay, by) = (iterate(A, ay[2]), iterate(B, by[2]))
    end
    return r
end

#@ base/bitarray.jl:1195-1199 made 1197
A::Union{BitMatrix, BitVector} / B::Union{BitMatrix, BitVector} = Array(A) / Array(B)

#@ base/bitarray.jl:1195-1199 made 1197
A::Union{BitMatrix, BitVector} \ B::Union{BitMatrix, BitVector} = Array(A) \ Array(B)

#@ base/bitarray.jl:1200-1200
(/)(B::BitArray, x::Number) = (/)(Array(B), x)

#@ base/bitarray.jl:1201-1201
(/)(x::Number, B::BitArray) = (/)(x, Array(B))

#@ base/bitarray.jl:1209-1212
function (==)(A::BitArray, B::BitArray)
    size(A) != size(B) && return false
    return A.chunks == B.chunks
end

#@ base/bitarray.jl:1214-1221
function cmp(A::BitVector, B::BitVector)
    Ac, Bc = A.chunks, B.chunks
    @inbounds for i in 1:min(length(Ac), length(Bc))
        d = xor(Ac[i], Bc[i])
        iszero(d) || return iszero(Bc[i] & d & -d) ? 1 : -1
    end
    return cmp(length(A), length(B))
end

#@ base/bitarray.jl:1228-1228
_reverse(A::BitArray, d::Tuple{Integer}) = _reverse(A, d[1])

#@ base/bitarray.jl:1229-1273
function _reverse(A::BitArray, d::Int)
    nd = ndims(A)
    1 ≤ d ≤ nd || throw(ArgumentError("dimension $d is not 1 ≤ $d ≤ $nd"))
    sd = size(A, d)
    (sd == 1 || isempty(A)) && return copy(A)

    B = similar(A)

    nnd = 0
    for i = 1:nd
        nnd += size(A,i)==1 || i==d
    end
    if nnd == nd
        # reverse along the only non-singleton dimension
        for i = 1:sd
            B[i] = A[sd+1-i]
        end
        return B
    end

    d_in = size(A)
    leading = d_in[1:(d-1)]
    M = prod(leading)
    N = length(A)
    stride = M * sd

    if M == 1
        for j = 0:stride:(N-stride)
            for i = 1:sd
                ri = sd+1-i
                B[j + ri] = A[j + i]
            end
        end
    else
        for i = 1:sd
            ri = sd+1-i
            for j=0:stride:(N-stride)
                offs = j + 1 + (i-1)*M
                boffs = j + 1 + (ri-1)*M
                copy_chunks!(B.chunks, boffs, A.chunks, offs, M)
            end
        end
    end
    return B
end

#@ base/bitarray.jl:1275-1327
function _reverse!(B::BitVector, ::Colon)
    # Basic idea: each chunk is divided into two blocks of size k = n % 64, and
    # h = 64 - k. Walk from either end (with indices i and j) reversing chunks
    # and separately ORing their two blocks into place.
    #
    #           chunk 3                  chunk 2                  chunk 1
    # ┌───────────────┬───────┐┌───────────────┬───────┐┌───────────────┬───────┐
    # │000000000000000│   E   ││       D       │   C   ││       B       │   A   │
    # └───────────────┴───────┘└───────────────┴───────┘└───────────────┴───────┘
    #                     k            h           k            h            k
    # yielding:
    # ┌───────────────┬───────┐┌───────────────┬───────┐┌───────────────┬───────┐
    # │000000000000000│  A'   ││      B'       │  C'   ││      D'       │  E'   │
    # └───────────────┴───────┘└───────────────┴───────┘└───────────────┴───────┘

    n = length(B)
    n == 0 && return B

    k = _mod64(n+63) + 1
    h = 64 - k

    i, j = 0, length(B.chunks)
    u = UInt64(0)
    v = bitreverse(B.chunks[j])
    B.chunks[j] = 0
    @inbounds while true
        i += 1
        if i == j
            break
        end
        u = bitreverse(B.chunks[i])
        B.chunks[i] = 0
        B.chunks[j] |= u >>> h
        B.chunks[i] |= v >>> h

        j -= 1
        if i == j
            break
        end
        v = bitreverse(B.chunks[j])
        B.chunks[j] = 0
        B.chunks[i] |= v << k
        B.chunks[j] |= u << k
    end

    if isodd(length(B.chunks))
        B.chunks[i] |= v >>> h
    else
        B.chunks[i] |= u << k
    end

    return B
end

#@ base/bitarray.jl:1329-1335
function (<<)(B::BitVector, i::UInt)
    n = length(B)
    i == 0 && return copy(B)
    A = falses(n)
    i < n && copy_chunks!(A.chunks, 1, B.chunks, Int(i+1), Int(n-i))
    return A
end

#@ base/bitarray.jl:1337-1343
function (>>>)(B::BitVector, i::UInt)
    n = length(B)
    i == 0 && return copy(B)
    A = falses(n)
    i < n && copy_chunks!(A.chunks, Int(i+1), B.chunks, 1, Int(n-i))
    return A
end

#@ base/bitarray.jl:1380-1380
(>>)(B::BitVector, i::Union{Int, UInt}) = B >>> i

#@ base/bitarray.jl:1418-1418
(<<)(B::BitVector, i::Int) = (i >=0 ? B << unsigned(i) : B >> unsigned(-i))

#@ base/bitarray.jl:1426-1426
(>>>)(B::BitVector, i::Int) = (i >=0 ? B >> unsigned(i) : B << unsigned(-i))

#@ base/bitarray.jl:1428-1428
circshift!(dest::BitVector, src::BitVector, i::Integer) = _circshift_int!(dest, src, Int(i))

#@ base/bitarray.jl:1429-1446
function _circshift_int!(dest::BitVector, src::BitVector, i::Int)
    i = Int(i)
    length(dest) == length(src) || throw(ArgumentError("destination and source should be of same size"))
    n = length(dest)
    n == 0 && return dest
    i %= n
    i == 0 && return (src === dest ? src : copyto!(dest, src))
    Bc = (src === dest ? copy(src.chunks) : src.chunks)
    if i > 0 # right
        copy_chunks!(dest.chunks, i+1, Bc, 1, n-i)
        copy_chunks!(dest.chunks, 1, Bc, n-i+1, i)
    else # left
        i = -i
        copy_chunks!(dest.chunks, 1, Bc, i+1, n-i)
        copy_chunks!(dest.chunks, n-i+1, Bc, 1, i)
    end
    return dest
end

#@ base/bitarray.jl:1448-1448
circshift!(B::BitVector, i::Integer) = circshift!(B, B, i)

#@ base/bitarray.jl:1460-1460
_count(::typeof(identity), B::BitArray, ::Colon, init) = bitcount(B.chunks; init)

#@ base/bitarray.jl:1462-1479
function unsafe_bitfindnext(Bc::Vector{UInt64}, start::Int)
    chunk_start = _div64(start-1)+1
    within_chunk_start = _mod64(start-1)
    mask = _msk64 << within_chunk_start

    @inbounds begin
        if Bc[chunk_start] & mask != 0
            return (chunk_start-1) << 6 + trailing_zeros(Bc[chunk_start] & mask) + 1
        end

        for i = chunk_start+1:length(Bc)
            if Bc[i] != 0
                return (i-1) << 6 + trailing_zeros(Bc[i]) + 1
            end
        end
    end
    return nothing
end

#@ base/bitarray.jl:1482-1487
function findnext(B::BitArray, start::Integer)
    start = Int(start)
    start > 0 || throw(BoundsError(B, start))
    start > length(B) && return nothing
    unsafe_bitfindnext(B.chunks, start)
end

#@ base/bitarray.jl:1492-1520
function findnextnot(B::BitArray, start::Int)
    start > 0 || throw(BoundsError(B, start))
    start > length(B) && return nothing

    Bc = B.chunks
    l = length(Bc)
    l == 0 && return nothing

    chunk_start = _div64(start-1)+1
    within_chunk_start = _mod64(start-1)
    mask = ~(_msk64 << within_chunk_start)

    @inbounds if chunk_start < l
        if Bc[chunk_start] | mask != _msk64
            return (chunk_start-1) << 6 + trailing_ones(Bc[chunk_start] | mask) + 1
        end
        for i = chunk_start+1:l-1
            if Bc[i] != _msk64
                return (i-1) << 6 + trailing_ones(Bc[i]) + 1
            end
        end
        if Bc[l] != _msk_end(B)
            return (l-1) << 6 + trailing_ones(Bc[l]) + 1
        end
    elseif Bc[l] | mask != _msk_end(B)
        return (l-1) << 6 + trailing_ones(Bc[l] | mask) + 1
    end
    return nothing
end

#@ base/bitarray.jl:1521-1521
findfirstnot(B::BitArray) = findnextnot(B,1)

#@ base/bitarray.jl:1534-1534
findnext(testf::Function, B::BitArray, start::Integer) = _findnext_int(testf, B, Int(start))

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
