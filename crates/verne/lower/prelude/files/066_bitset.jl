# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/bitset.jl:3-3
const Bits = Vector{UInt64}

#@ base/bitset.jl:4-4
const CHK0 = zero(UInt64)

#@ base/bitset.jl:5-5
const NO_OFFSET = Int === Int64 ? -one(Int) << 60 : -one(Int) << 29

#@ base/bitset.jl:13-23
mutable struct BitSet <: AbstractSet{Int}
    const bits::Vector{UInt64}
    # 1st stored Int equals 64*offset
    offset::Int

    function BitSet()
        a = Vector{UInt64}(undef, 4) # start with some initial space for holding 0:255 without additional allocations later
        setfield!(a, :size, (0,)) # aka `empty!(a)` inlined
        return new(a, NO_OFFSET)
   end
end

#@ base/bitset.jl:33-33
BitSet(itr) = union!(BitSet(), itr)

#@ base/bitset.jl:36-41
function union!(s::BitSet, itr)
    for x in itr
        push!(s, x)
    end
    return s
end

#@ base/bitset.jl:43-43
@inline intoffset(s::BitSet) = s.offset << 6

#@ base/bitset.jl:45-45
empty(s::BitSet, ::Type{Int}=Int) = BitSet()

#@ base/bitset.jl:46-46
emptymutable(s::BitSet, ::Type{Int}=Int) = BitSet()

#@ base/bitset.jl:48-48
copy(s1::BitSet) = copy!(BitSet(), s1)

#@ base/bitset.jl:49-49
copymutable(s::BitSet) = copy(s)

#@ base/bitset.jl:51-56
function copy!(dest::BitSet, src::BitSet)
    resize!(dest.bits, length(src.bits))
    copyto!(dest.bits, src.bits)
    dest.offset = src.offset
    dest
end

#@ base/bitset.jl:58-61
function sizehint!(s::BitSet, n::Integer; first::Bool=false, shrink::Bool=true)
    sizehint!(s.bits, (n+63) >> 6; first, shrink)
    s
end

#@ base/bitset.jl:63-68
function _bits_getindex(b::Bits, n::Int, offset::Int)
    ci = _div64(n) - offset + 1
    1 <= ci <= length(b) || return false
    @inbounds r = (b[ci] & (one(UInt64) << _mod64(n))) != 0
    r
end

#@ base/bitset.jl:70-76
function _bits_findnext(b::Bits, start::Int)
    # start is 0-based
    # @assert start >= 0
    _div64(start) + 1 > length(b) && return -1
    ind = unsafe_bitfindnext(b, start+1)
    ind === nothing ? -1 : ind - 1
end

#@ base/bitset.jl:78-84
function _bits_findprev(b::Bits, start::Int)
    # start is 0-based
    # @assert start <= 64 * length(b) - 1
    start >= 0 || return -1
    ind = unsafe_bitfindprev(b, start+1)
    ind === nothing ? -1 : ind - 1
end

#@ base/bitset.jl:87-111
@inline function _setint!(s::BitSet, idx::Int, b::Bool)
    cidx = _div64(idx)
    len = length(s.bits)
    diff = cidx - s.offset
    if diff >= len
        b || return s # setting a bit to zero outside the set's bits is a no-op

        # we put the following test within one of the two branches,
        # with the NO_OFFSET trick, to avoid having to perform it at
        # each and every call to _setint!
        if s.offset == NO_OFFSET # initialize the offset
            # we assume isempty(s.bits)
            s.offset = cidx
            diff = 0
        end
        _growend0!(s.bits, diff - len + 1)
    elseif diff < 0
        b || return s
        _growbeg0!(s.bits, -diff)
        s.offset += diff
        diff = 0
    end
    _unsafe_bitsetindex!(s.bits, b, diff+1, _mod64(idx))
    s
end

#@ base/bitset.jl:116-122
@inline function _growend0!(b::Bits, nchunks::Int)
    len = length(b)
    _growend!(b, nchunks)
    for i in len+1:length(b)
        @inbounds b[i] = CHK0 # resize! gives dirty memory
    end
end

#@ base/bitset.jl:124-129
@inline function _growbeg0!(b::Bits, nchunks::Int)
    _growbeg!(b, nchunks)
    for i in 1:nchunks
        @inbounds b[i] = CHK0
    end
end

#@ base/bitset.jl:131-167
function union!(s::BitSet, r::AbstractUnitRange{<:Integer})
    isempty(r) && return s
    a, b = Int(first(r)), Int(last(r))
    cidxa = _div64(a)
    cidxb = _div64(b)
    if s.offset == NO_OFFSET
        s.offset = cidxa
    end
    len = length(s.bits)
    diffa = cidxa - s.offset
    diffb = cidxb - s.offset

    # grow s.bits as necessary
    if diffb >= len
        _growend0!(s.bits, diffb - len + 1)
    end
    if diffa < 0
        _growbeg0!(s.bits, -diffa)
        s.offset = cidxa # s.offset += diffa
        diffb -= diffa
        diffa = 0
    end

    # update s.bits
    i = _mod64(a)
    j = _mod64(b)
    @inbounds if diffa == diffb
        s.bits[diffa + 1] |= (((~CHK0) >> i) << (i+63-j)) >> (63-j)
    else
        s.bits[diffa + 1] |= ((~CHK0) >> i) << i
        s.bits[diffb + 1] |= (~CHK0  << (63-j)) >> (63-j)
        for n = diffa+1:diffb-1
            s.bits[n+1] = ~CHK0
        end
    end
    s
end

#@ base/bitset.jl:169-184
function _matched_map!(f, s1::BitSet, s2::BitSet)
    left_false_is_false = f(false, false) == f(false, true) == false
    right_false_is_false = f(false, false) == f(true, false) == false

    # we must first handle the NO_OFFSET case; we could test for
    # isempty(s1) but it can be costly, so the user has to call
    # empty!(s1) themselves before-hand to re-initialize to NO_OFFSET
    if s1.offset == NO_OFFSET
        return left_false_is_false ? s1 : copy!(s1, s2)
    elseif s2.offset == NO_OFFSET
        return right_false_is_false ? empty!(s1) : s1
    end
    s1.offset = _matched_map!(f, s1.bits, s1.offset, s2.bits, s2.offset,
                              left_false_is_false, right_false_is_false)
    s1
end

#@ base/bitset.jl:189-253
function _matched_map!(f, a1::Bits, b1::Int, a2::Bits, b2::Int,
                       left_false_is_false::Bool, right_false_is_false::Bool)
    l1, l2 = length(a1), length(a2)
    bdiff = b2 - b1
    e1, e2 = l1+b1, l2+b2
    ediff = e2 - e1

    # map! over the common indices
    @inbounds for i = max(1, 1+bdiff):min(l1, l2+bdiff)
        a1[i] = f(a1[i], a2[i-bdiff])
    end

    if ediff > 0
        if left_false_is_false
            # We don't need to worry about the trailing bits — they're all false
        else # @assert f(false, x) == x
            _growend!(a1, ediff)
            # if a1 and a2 are not overlapping, we infer implied "false" values from a2
            for outer l1 = l1+1:bdiff
                @inbounds a1[l1] = CHK0
            end
            # update ediff in case l1 was updated
            ediff = e2 - l1 - b1
            # copy actual chunks from a2
            unsafe_copyto!(a1, l1+1, a2, l2+1-ediff, ediff)
            l1 = length(a1)
        end
    elseif ediff < 0
        if right_false_is_false
            # We don't need to worry about the trailing bits — they're all false
            _deleteend!(a1, min(l1, -ediff))
            # no need to update l1, as if bdiff > 0 (case below), then bdiff will
            # be smaller anyway than an updated l1
        else # @assert f(x, false) == x
            # We don't need to worry about the trailing bits — they already have the
            # correct value
        end
    end

    if bdiff < 0
        if left_false_is_false
            # We don't need to worry about the leading bits — they're all false
        else # @assert f(false, x) == x
            _growbeg!(a1, -bdiff)
            # if a1 and a2 are not overlapping, we infer implied "false" values from a2
            for i = l2+1:-bdiff
                @inbounds a1[i] = CHK0
            end
            b1 += bdiff # updated return value

            # copy actual chunks from a2
            unsafe_copyto!(a1, 1, a2, 1, min(-bdiff, l2))
        end
    elseif bdiff > 0
        if right_false_is_false
            # We don't need to worry about the trailing bits — they're all false
            _deletebeg!(a1, min(l1, bdiff))
            b1 += bdiff
        else # @assert f(x, false) == x
            # We don't need to worry about the trailing bits — they already have the
            # correct value
        end
    end
    b1 # the new offset
end

#@ base/bitset.jl:255-255
@inline push!(s::BitSet, n::Integer) = _setint!(s, Int(n), true)

#@ base/bitset.jl:257-257
push!(s::BitSet, ns::Integer...) = (for n in ns; push!(s, n); end; s)

#@ base/bitset.jl:259-259
@inline pop!(s::BitSet) = pop!(s, last(s))

#@ base/bitset.jl:261-268
@inline function pop!(s::BitSet, n::Integer)
    if n in s
        delete!(s, n)
        n
    else
        throw(KeyError(n))
    end
end

#@ base/bitset.jl:270-277
@inline function pop!(s::BitSet, n::Integer, default)
    if n in s
        delete!(s, n)
        n
    else
        default
    end
end

#@ base/bitset.jl:279-279
@inline _is_convertible_Int(n) = typemin(Int) <= n <= typemax(Int)

#@ base/bitset.jl:280-280
@inline delete!(s::BitSet, n::Int) = _setint!(s, n, false)

#@ base/bitset.jl:281-281
@inline delete!(s::BitSet, n::Integer) = _is_convertible_Int(n) ? delete!(s, Int(n)) : s

#@ base/bitset.jl:283-283
popfirst!(s::BitSet) = pop!(s, first(s))

#@ base/bitset.jl:285-289
function empty!(s::BitSet)
    empty!(s.bits)
    s.offset = NO_OFFSET
    s
end

#@ base/bitset.jl:291-291
isempty(s::BitSet) = _check0(s.bits, 1, length(s.bits))

#@ base/bitset.jl:295-295
union(s::BitSet, sets...) = union!(copy(s), sets...)

#@ base/bitset.jl:296-296
union!(s1::BitSet, s2::BitSet) = _matched_map!(|, s1, s2)

#@ base/bitset.jl:298-299
intersect(s1::BitSet, s2::BitSet) =
    length(s1.bits) < length(s2.bits) ? intersect!(copy(s1), s2) : intersect!(copy(s2), s1)

#@ base/bitset.jl:301-301
intersect!(s1::BitSet, s2::BitSet) = _matched_map!(&, s1, s2)

#@ base/bitset.jl:303-303
setdiff!(s1::BitSet, s2::BitSet) = _matched_map!((p, q) -> p & ~q, s1, s2)

#@ base/bitset.jl:305-310
function symdiff!(s::BitSet, ns::AbstractSet{<:Integer})
    for x in ns
        int_symdiff!(s, x)
    end
    return s
end

#@ base/bitset.jl:312-317
function int_symdiff!(s::BitSet, n::Integer)
    n0 = Int(n)
    val = !(n0 in s)
    _setint!(s, n0, val)
    s
end

#@ base/bitset.jl:319-319
symdiff!(s1::BitSet, s2::BitSet) = _matched_map!(xor, s1, s2)

#@ base/bitset.jl:321-321
filter!(f, s::BitSet) = unsafe_filter!(f, s)

#@ base/bitset.jl:323-323
@inline in(n::Int, s::BitSet) = _bits_getindex(s.bits, n, s.offset)
