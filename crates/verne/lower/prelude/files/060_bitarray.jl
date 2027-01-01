# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/bitarray.jl:24-42
mutable struct BitArray{N} <: AbstractArray{Bool, N}
    chunks::Vector{UInt64}
    len::Int
    dims::NTuple{N,Int}
    function BitArray{N}(::UndefInitializer, dims::Vararg{Int,N}) where N
        i = 1
        for d in dims
            d >= 0 || throw(ArgumentError("dimension size must be ≥ 0, got $d for dimension $i"))
            i += 1
        end
        n = Core.checked_dims(dims...)
        nc = num_bit_chunks(n)
        chunks = Vector{UInt64}(undef, nc)
        nc > 0 && (chunks[end] = UInt64(0))
        b = new(chunks, n)
        N != 1 && (b.dims = dims)
        return b
    end
end

#@ base/bitarray.jl:68-68
BitArray(::UndefInitializer, dims::Integer...) = BitArray(undef, map(Int,dims))

#@ base/bitarray.jl:69-69
BitArray{N}(::UndefInitializer, dims::Integer...) where {N} = BitArray{N}(undef, map(Int,dims))::BitArray{N}

#@ base/bitarray.jl:70-70
BitArray(::UndefInitializer, dims::NTuple{N,Integer}) where {N} = BitArray{N}(undef, map(Int, dims)...)

#@ base/bitarray.jl:71-71
BitArray{N}(::UndefInitializer, dims::NTuple{N,Integer}) where {N} = BitArray{N}(undef, map(Int, dims)...)

#@ base/bitarray.jl:73-73
const BitVector = BitArray{1}

#@ base/bitarray.jl:74-74
const BitMatrix = BitArray{2}

#@ base/bitarray.jl:76-76
BitVector() = BitVector(undef, 0)

#@ base/bitarray.jl:95-98
function BitVector(nt::Tuple{Vararg{Bool}})
    bv = BitVector(undef, length(nt))
    bv .= nt
end

#@ base/bitarray.jl:102-102
length(B::BitArray) = B.len

#@ base/bitarray.jl:103-103
size(B::BitVector) = (B.len,)

#@ base/bitarray.jl:104-104
size(B::BitArray) = B.dims

#@ base/bitarray.jl:106-106
isassigned(B::BitArray, i::Int) = 1 <= i <= length(B)

#@ base/bitarray.jl:108-108
IndexStyle(::Type{<:BitArray}) = IndexLinear()

#@ base/bitarray.jl:110-110
dataids(B::BitArray) = dataids(B.chunks)

#@ base/bitarray.jl:114-114
const _msk64 = ~UInt64(0)

#@ base/bitarray.jl:115-115
@inline _div64(l) = l >> 6

#@ base/bitarray.jl:116-116
@inline _mod64(l) = l & 63

#@ base/bitarray.jl:117-117
@inline _blsr(x)= x & (x-1) #zeros the last set bit. Has native instruction on many archs. needed in multidimensional.jl

#@ base/bitarray.jl:118-118
@inline _msk_end(l::Int) = _msk64 >>> _mod64(-l)

#@ base/bitarray.jl:119-119
@inline _msk_end(B::BitArray) = _msk_end(length(B))

#@ base/bitarray.jl:120-120
num_bit_chunks(n::Int) = _div64(n) + !iszero(_mod64(n))

#@ base/bitarray.jl:122-122
@inline get_chunks_id(i::Int) = _div64(i-1)+1, _mod64(i-1)

#@ base/bitarray.jl:124-133
function glue_src_bitchunks(src::Vector{UInt64}, k::Int, ks1::Int, msk_s0::UInt64, ls0::Int)
    @inbounds begin
        chunk = ((src[k] & msk_s0) >>> ls0)
        if ks1 > k && ls0 > 0
            chunk_n = (src[k + 1] & ~msk_s0)
            chunk |= (chunk_n << (64 - ls0))
        end
    end
    return chunk
end

#@ base/bitarray.jl:135-187
function copy_chunks!(dest::Vector{UInt64}, pos_d::Int, src::Vector{UInt64}, pos_s::Int, numbits::Int)
    numbits == 0 && return
    if dest === src && pos_d > pos_s
        return copy_chunks_rtol!(dest, pos_d, pos_s, numbits)
    end

    kd0, ld0 = get_chunks_id(pos_d)
    kd1, ld1 = get_chunks_id(pos_d + numbits - 1)
    ks0, ls0 = get_chunks_id(pos_s)
    ks1, ls1 = get_chunks_id(pos_s + numbits - 1)

    delta_kd = kd1 - kd0
    delta_ks = ks1 - ks0

    u = _msk64
    msk_d0 = ~(u << ld0)
    msk_d1 = (u << (ld1+1))
    if delta_kd == 0
        msk_d0 |= msk_d1
    end
    msk_s0 = (u << ls0)
    if delta_ks == 0
        msk_s0 &= ~(u << (ls1+1))
    end

    chunk_s0 = glue_src_bitchunks(src, ks0, ks1, msk_s0, ls0)

    dest[kd0] = (dest[kd0] & msk_d0) | ((chunk_s0 << ld0) & ~msk_d0)

    delta_kd == 0 && return

    for i = 1 : kd1 - kd0 - 1
        chunk_s1 = glue_src_bitchunks(src, ks0 + i, ks1, msk_s0, ls0)

        chunk_s = (chunk_s0 >>> (64 - ld0)) | (chunk_s1 << ld0)

        dest[kd0 + i] = chunk_s

        chunk_s0 = chunk_s1
    end

    if ks1 >= ks0 + delta_kd
        chunk_s1 = glue_src_bitchunks(src, ks0 + delta_kd, ks1, msk_s0, ls0)
    else
        chunk_s1 = UInt64(0)
    end

    chunk_s = (chunk_s0 >>> (64 - ld0)) | (chunk_s1 << ld0)

    dest[kd1] = (dest[kd1] & msk_d1) | (chunk_s & ~msk_d1)

    return
end

#@ base/bitarray.jl:189-233
function copy_chunks_rtol!(chunks::Vector{UInt64}, pos_d::Int, pos_s::Int, numbits::Int)
    pos_d == pos_s && return
    pos_d < pos_s && return copy_chunks!(chunks, pos_d, chunks, pos_s, numbits)

    left = numbits
    s = min(left, 64)
    b = left - s
    ps = pos_s + b
    pd = pos_d + b
    u = _msk64
    while left > 0
        kd0, ld0 = get_chunks_id(pd)
        kd1, ld1 = get_chunks_id(pd + s - 1)
        ks0, ls0 = get_chunks_id(ps)
        ks1, ls1 = get_chunks_id(ps + s - 1)

        delta_kd = kd1 - kd0
        delta_ks = ks1 - ks0

        msk_d0 = ~(u << ld0)
        msk_d1 = (u << (ld1+1))
        if delta_kd == 0
            msk_d0 |= msk_d1
        end
        msk_s0 = (u << ls0)
        if delta_ks == 0
            msk_s0 &= ~(u << (ls1+1))
        end

        chunk_s0 = glue_src_bitchunks(chunks, ks0, ks1, msk_s0, ls0) & ~(u << s)
        chunks[kd0] = (chunks[kd0] & msk_d0) | ((chunk_s0 << ld0) & ~msk_d0)

        if delta_kd != 0
            chunk_s = (chunk_s0 >>> (64 - ld0))

            chunks[kd1] = (chunks[kd1] & msk_d1) | (chunk_s & ~msk_d1)
        end

        left -= s
        s = min(left, 64)
        b = left - s
        ps = pos_s + b
        pd = pos_d + b
    end
end

#@ base/bitarray.jl:235-259
function fill_chunks!(Bc::Array{UInt64}, x::Bool, pos::Int, numbits::Int)
    numbits <= 0 && return
    k0, l0 = get_chunks_id(pos)
    k1, l1 = get_chunks_id(pos+numbits-1)

    u = _msk64
    msk0 = (u << l0)
    msk1 = ~(u << (l1+1))
    if k1 == k0
        msk0 &= msk1
    end
    @inbounds if x
        Bc[k0] |= msk0
        for k = k0+1:k1-1
            Bc[k] = u
        end
        k1 > k0 && (Bc[k1] |= msk1)
    else
        Bc[k0] &= ~msk0
        for k = k0+1:k1-1
            Bc[k] = 0
        end
        k1 > k0 && (Bc[k1] &= ~msk1)
    end
end

#@ base/bitarray.jl:261-262
copy_to_bitarray_chunks!(dest::Vector{UInt64}, pos_d::Int, src::BitArray, pos_s::Int, numbits::Int) =
    copy_chunks!(dest, pos_d, src.chunks, pos_s, numbits)

#@ base/bitarray.jl:266-272
function pack8bools(z::UInt64)
    z |= z >>> 7
    z |= z >>> 14
    z |= z >>> 28
    z &= 0xFF
    return z
end

#@ base/bitarray.jl:274-337
function copy_to_bitarray_chunks!(Bc::Vector{UInt64}, pos_d::Int, C::Array{Bool}, pos_s::Int, numbits::Int)
    kd0, ld0 = get_chunks_id(pos_d)
    kd1, ld1 = get_chunks_id(pos_d + numbits - 1)

    delta_kd = kd1 - kd0

    u = _msk64
    if delta_kd == 0
        msk_d0 = msk_d1 = ~(u << ld0) | (u << (ld1+1))
        lt0 = ld1
    else
        msk_d0 = ~(u << ld0)
        msk_d1 = (u << (ld1+1))
        lt0 = 63
    end

    bind = kd0
    ind = pos_s
    @inbounds if ld0 > 0
        c = UInt64(0)
        for j = ld0:lt0
            c |= (UInt64(C[ind]) << j)
            ind += 1
        end
        Bc[kd0] = (Bc[kd0] & msk_d0) | (c & ~msk_d0)
        bind += 1
    end

    nc = _div64(numbits - ind + pos_s)
    nc8 = (nc >>> 3) << 3
    if nc8 > 0
        ind8 = 1
        P8 = Ptr{UInt64}(pointer(C, ind)) # unaligned i64 pointer
        @inbounds for _ = 1:nc8
            c = UInt64(0)
            for j = 0:7
                # unaligned load
                c |= (pack8bools(unsafe_load(P8, ind8)) << (j<<3))
                ind8 += 1
            end
            Bc[bind] = c
            bind += 1
        end
        ind += (ind8-1) << 3
    end
    @inbounds for _ = (nc8+1):nc
        c = UInt64(0)
        for j = 0:63
            c |= (UInt64(C[ind]) << j)
            ind += 1
        end
        Bc[bind] = c
        bind += 1
    end
    @inbounds if bind ≤ kd1
        @assert bind == kd1 "bind != kd1"
        c = UInt64(0)
        for j = 0:ld1
            c |= (UInt64(C[ind]) << j)
            ind += 1
        end
        Bc[kd1] = (Bc[kd1] & msk_d1) | (c & ~msk_d1)
    end
end

#@ base/bitarray.jl:344-344
const bitcache_chunks = 64 # this can be changed

#@ base/bitarray.jl:345-345
const bitcache_size = 64 * bitcache_chunks # do not change this

#@ base/bitarray.jl:347-348
dumpbitcache(Bc::Vector{UInt64}, bind::Int, C::Vector{Bool}) =
    copy_to_bitarray_chunks!(Bc, ((bind - 1) << 6) + 1, C, 1, min(bitcache_size, (length(Bc)-bind+1) << 6))

#@ base/bitarray.jl:352-355
function iterate(B::BitArray, i::Int=0)
    i >= length(B) && return nothing
    (B.chunks[_div64(i)+1] & (UInt64(1)<<_mod64(i)) != 0, i+1)
end

#@ base/bitarray.jl:359-359
similar(B::BitArray) = BitArray(undef, size(B))

#@ base/bitarray.jl:360-360
similar(B::BitArray, dims::Int...) = BitArray(undef, dims)

#@ base/bitarray.jl:361-361
similar(B::BitArray, dims::Dims) = BitArray(undef, dims...)

#@ base/bitarray.jl:363-363
similar(B::BitArray, T::Type{Bool}, dims::Dims) = BitArray(undef, dims)

#@ base/bitarray.jl:366-366
similar(B::BitArray, T::Type, dims::Dims) = Array{T}(undef, dims)

#@ base/bitarray.jl:368-379
function fill!(B::BitArray, x)
    y = convert(Bool, x)
    isempty(B) && return B
    Bc = B.chunks
    if !y
        fill!(Bc, 0)
    else
        fill!(Bc, _msk64)
        Bc[end] &= _msk_end(B)
    end
    return B
end

#@ base/bitarray.jl:394-394
falses(dims::DimOrInd...) = falses(dims)

#@ base/bitarray.jl:395-395
falses(dims::NTuple{N, Union{Integer, OneTo}}) where {N} = falses(map(to_dim, dims))

#@ base/bitarray.jl:396-396
falses(dims::NTuple{N, Integer}) where {N} = fill!(BitArray(undef, dims), false)

#@ base/bitarray.jl:397-397
falses(dims::Tuple{}) = fill!(BitArray(undef, dims), false)
