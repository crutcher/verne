# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/strings/string.jl:32-48
struct StringView{T <: AbstractVector{UInt8}} <: AbstractString
    data::T

    function StringView{T}(data::T) where {T <: AbstractVector{UInt8}}
        # For now, StringViews code assumes one-based indexing
        require_one_based_indexing(data)

        # Prevent someone constructing e.g. a `StringView{AbstractVector{UInt8}}`,
        # the existence of which will complicate the implementation and provide
        # no usability benefit.
        if !isconcretetype(T)
            throw(ArgumentError("StringView must be parameterized with a concrete type"))
        end

        new{T}(data)
    end
end

#@ base/strings/string.jl:56-59
struct StringIndexError <: Exception
    string::AbstractString
    index::Int
end

#@ base/strings/string.jl:60-61
@noinline string_index_err((@nospecialize s::AbstractString), i::Integer) =
    throw(StringIndexError(s, Int(i)))

#@ base/strings/string.jl:80-80
@inline between(b::T, lo::T, hi::T) where {T<:Integer} = (lo ≤ b) & (b ≤ hi)

#@ base/strings/string.jl:114-114
String(v::AbstractVector{UInt8}) = unsafe_takestring(copyto!(StringMemory(length(v)), v))

#@ base/strings/string.jl:116-129 signature
function String(v::Vector{UInt8})
    Core._unheld_body()
end

#@ base/strings/string.jl:138-140 signature
function unsafe_takestring(m::Memory{UInt8})
    Core._unheld_body()
end

#@ base/strings/string.jl:161-161
takestring!(v::Vector{UInt8}) = String(v)

#@ base/strings/string.jl:165-165
const _string_n_override = 0x04ee

#@ base/strings/string.jl:174-174
String(s::AbstractString) = print_to_string(s)

#@ base/strings/string.jl:175-175
@assume_effects :total String(s::Symbol) = unsafe_string(unsafe_convert(Ptr{UInt8}, s))

#@ base/strings/string.jl:177-177 signature
unsafe_wrap(::Type{Memory{UInt8}}, s::String) = Core._unheld_body()

#@ base/strings/string.jl:178-178
unsafe_wrap(::Type{Vector{UInt8}}, s::String) = wrap(Array, unsafe_wrap(Memory{UInt8}, s))

#@ base/strings/string.jl:180-180
Vector{UInt8}(s::CodeUnits{UInt8,String}) = copyto!(Vector{UInt8}(undef, length(s)), s)

#@ base/strings/string.jl:181-181
Vector{UInt8}(s::String) = Vector{UInt8}(codeunits(s))

#@ base/strings/string.jl:182-182
Array{UInt8}(s::String)  = Vector{UInt8}(codeunits(s))

#@ base/strings/string.jl:184-184
String(s::CodeUnits{UInt8,String}) = s.s

#@ base/strings/string.jl:188-188
pointer(s::String) = unsafe_convert(Ptr{UInt8}, s)

#@ base/strings/string.jl:189-189
pointer(s::String, i::Integer) = pointer(s) + Int(i)::Int - 1

#@ base/strings/string.jl:191-191
ncodeunits(s::String) = Core.sizeof(s)

#@ base/strings/string.jl:192-192
codeunit(s::String) = UInt8

#@ base/strings/string.jl:194-194
codeunit(s::String, i::Integer) = codeunit(s, Int(i)::Int)

#@ base/strings/string.jl:195-199
@assume_effects :foldable @inline function codeunit(s::String, i::Int)
    @boundscheck checkbounds(s, i)
    b = GC.@preserve s unsafe_load(pointer(s, i))
    return b
end

#@ base/strings/string.jl:203-203
@assume_effects :total _memcmp(a::String, b::String) = @invoke _memcmp(a::Union{Ptr{UInt8},AbstractString},b::Union{Ptr{UInt8},AbstractString})

#@ base/strings/string.jl:205-205
_memcmp(a::Union{Ptr{UInt8},AbstractString}, b::Union{Ptr{UInt8},AbstractString}) = _memcmp(a, b, min(sizeof(a), sizeof(b)))

#@ base/strings/string.jl:206-212
function _memcmp(a::Union{Ptr{UInt8},AbstractString}, b::Union{Ptr{UInt8},AbstractString}, len::Int)
    GC.@preserve a b begin
        pa = unsafe_convert(Ptr{UInt8}, a)
        pb = unsafe_convert(Ptr{UInt8}, b)
        memcmp(pa, pb, len % Csize_t) % Int
    end
end

#@ base/strings/string.jl:214-218
function cmp(a::String, b::String)
    al, bl = sizeof(a), sizeof(b)
    c = _memcmp(a, b)
    return c < 0 ? -1 : c > 0 ? +1 : cmp(al,bl)
end

#@ base/strings/string.jl:220-220
==(a::String, b::String) = a===b

#@ base/strings/string.jl:222-222
typemin(::Type{String}) = ""

#@ base/strings/string.jl:223-223
typemin(::String) = typemin(String)

#@ base/strings/string.jl:227-227
@propagate_inbounds thisind(s::String, i::Int) = _thisind_str(s, i)

#@ base/strings/string.jl:231-231
@assume_effects :nothrow lastindex(s::String) = thisind(s, ncodeunits(s)::Int)

#@ base/strings/string.jl:234-253
@inline function _thisind_str(s, i::Int)
    i == 0 && return 0
    n = ncodeunits(s)
    i == n + 1 && return i
    @boundscheck between(i, 1, n) || throw(BoundsError(s, i))
    @inbounds b = codeunit(s, i)
    (b & 0xc0 == 0x80) & (i-1 > 0) || return i
    (@noinline function _thisind_continued(s, i) # mark the rest of the function as a slow-path
        local b
        @inbounds b = codeunit(s, i-1)
        between(b, 0b11000000, 0b11110111) && return i-1
        (b & 0xc0 == 0x80) & (i-2 > 0) || return i
        @inbounds b = codeunit(s, i-2)
        between(b, 0b11100000, 0b11110111) && return i-2
        (b & 0xc0 == 0x80) & (i-3 > 0) || return i
        @inbounds b = codeunit(s, i-3)
        between(b, 0b11110000, 0b11110111) && return i-3
        return i
    end)(s, i)
end

#@ base/strings/string.jl:255-255
@propagate_inbounds nextind(s::String, i::Int) = _nextind_str(s, i)

#@ base/strings/string.jl:258-288
@inline function _nextind_str(s, i::Int)
    i == 0 && return 1
    n = ncodeunits(s)
    @boundscheck between(i, 1, n) || throw(BoundsError(s, i))
    @inbounds l = codeunit(s, i)
    between(l, 0x80, 0xf7) || return i+1
    (@noinline function _nextind_continued(s, i, n, l) # mark the rest of the function as a slow-path
        if l < 0xc0
            # handle invalid codeunit index by scanning back to the start of this index
            # (which may be the same as this index)
            i′ = @inbounds thisind(s, i)
            i′ >= i && return i+1
            i = i′
            @inbounds l = codeunit(s, i)
            (l < 0x80) | (0xf8 ≤ l) && return i+1
            @assert l >= 0xc0 "invalid codeunit"
        end
        # first continuation byte
        (i += 1) > n && return i
        @inbounds b = codeunit(s, i)
        b & 0xc0 ≠ 0x80 && return i
        ((i += 1) > n) | (l < 0xe0) && return i
        # second continuation byte
        @inbounds b = codeunit(s, i)
        b & 0xc0 ≠ 0x80 && return i
        ((i += 1) > n) | (l < 0xf0) && return i
        # third continuation byte
        @inbounds b = codeunit(s, i)
        return ifelse(b & 0xc0 ≠ 0x80, i, i+1)
    end)(s, i, n, l)
end

#@ base/strings/string.jl:352-352
const _UTF8DFAState = UInt32

#@ base/strings/string.jl:410-410
const _UTF8_DFA_ASCII = _UTF8DFAState(0) #This state represents the start and end of any valid string

#@ base/strings/string.jl:411-411
const _UTF8_DFA_ACCEPT = _UTF8DFAState(4) #This state represents the start and end of any valid string

#@ base/strings/string.jl:412-412
const _UTF8_DFA_INVALID = _UTF8DFAState(10) # If the state machine is ever in this state just stop

#@ base/strings/string.jl:415-415
@inline _utf_dfa_step(state::_UTF8DFAState, byte::UInt8) = @inbounds (_UTF8_DFA_TABLE[byte+1] >> state) & _UTF8DFAState(0x0000001E)

#@ base/strings/string.jl:417-422
@inline function _isvalid_utf8_dfa(state::_UTF8DFAState, bytes::AbstractVector{UInt8}, first::Int = firstindex(bytes), last::Int = lastindex(bytes))
    for i = first:last
       @inbounds state = _utf_dfa_step(state, bytes[i])
    end
    return (state)
end

#@ base/strings/string.jl:424-433
@inline function  _find_nonascii_chunk(chunk_size,cu::AbstractVector{CU}, first,last) where {CU}
    n=first
    while n <= last - chunk_size
        _isascii(cu,n,n+chunk_size-1) || return n
        n += chunk_size
    end
    n= last-chunk_size+1
    _isascii(cu,n,last) || return n
    return nothing
end

#@ base/strings/string.jl:441-441
 byte_string_classify(s::AbstractString) = byte_string_classify(codeunits(s))

#@ base/strings/string.jl:444-456
function byte_string_classify(bytes::AbstractVector{UInt8})
    chunk_size = 1024
    chunk_threshold =  chunk_size + (chunk_size ÷ 2)
    first, last = firstindex(bytes), lastindex(bytes)
    if length(bytes) > chunk_threshold
        start = _find_nonascii_chunk(chunk_size,bytes,first,last)
        isnothing(start) && return 1
    else
        _isascii(bytes,first,last) && return 1
        start = first
    end
    return _byte_string_classify_nonascii(bytes,start,last)
end

#@ base/strings/string.jl:458-479
function _byte_string_classify_nonascii(bytes::AbstractVector{UInt8}, first::Int, last::Int)
    chunk_size = 256

    start = first
    stop = min(last,first + chunk_size - 1)
    state = _UTF8_DFA_ACCEPT
    while start <= last
        # try to process ascii chunks
        while state == _UTF8_DFA_ACCEPT
            _isascii(bytes,start,stop) || break
            (start = start + chunk_size) <= last || break
            stop = min(last,stop + chunk_size)
        end
        # Process non ascii chunk
        state = _isvalid_utf8_dfa(state,bytes,start,stop)
        state == _UTF8_DFA_INVALID && return 0

        start = start + chunk_size
        stop = min(last,stop + chunk_size)
    end
    return ifelse(state == _UTF8_DFA_ACCEPT,2,0)
end

#@ base/strings/string.jl:481-481
isvalid(::Type{String}, bytes::AbstractVector{UInt8}) = (@inline byte_string_classify(bytes)) ≠ 0

#@ base/strings/string.jl:482-482
isvalid(::Type{String}, s::AbstractString) =  (@inline byte_string_classify(s)) ≠ 0

#@ base/strings/string.jl:484-484
@inline isvalid(s::AbstractString) = @inline isvalid(String, codeunits(s))

#@ base/strings/string.jl:486-486
is_valid_continuation(c) = c & 0xc0 == 0x80
