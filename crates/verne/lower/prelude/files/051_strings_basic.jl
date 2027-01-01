# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/strings/basic.jl:84-84
const CodeunitType = Union{Type{UInt8},Type{UInt16},Type{UInt32}}

#@ base/strings/basic.jl:107-108
@propagate_inbounds codeunit(s::AbstractString, i::Integer) = i isa Int ?
    throw(MethodError(codeunit, (s, i))) : codeunit(s, Int(i)::Int)

#@ base/strings/basic.jl:143-144
@propagate_inbounds isvalid(s::AbstractString, i::Integer) = i isa Int ?
    throw(MethodError(isvalid, (s, i))) : isvalid(s, Int(i)::Int)

#@ base/strings/basic.jl:156-157
@propagate_inbounds iterate(s::AbstractString, i::Integer) = i isa Int ?
    throw(MethodError(iterate, (s, i))) : iterate(s, Int(i)::Int)

#@ base/strings/basic.jl:161-161
eltype(::Type{<:AbstractString}) = Char # some string types may use another AbstractChar

#@ base/strings/basic.jl:178-178
sizeof(s::AbstractString) = ncodeunits(s)::Int * sizeof(codeunit(s)::CodeunitType)

#@ base/strings/basic.jl:179-179
firstindex(s::AbstractString) = 1

#@ base/strings/basic.jl:180-180
lastindex(s::AbstractString) = thisind(s, ncodeunits(s)::Int)

#@ base/strings/basic.jl:181-181
isempty(s::AbstractString) = iszero(ncodeunits(s)::Int)

#@ base/strings/basic.jl:183-183
@propagate_inbounds first(s::AbstractString) = s[firstindex(s)]

#@ base/strings/basic.jl:185-188
function getindex(s::AbstractString, i::Integer)
    @boundscheck checkbounds(s, i)
    @inbounds return isvalid(s, i) ? (iterate(s, i)::NTuple{2,Any})[1] : string_index_err(s, i)
end

#@ base/strings/basic.jl:190-190
getindex(s::AbstractString, i::Colon) = s

#@ base/strings/basic.jl:193-194
getindex(s::AbstractString, v::AbstractVector{<:Integer}) =
    sprint(io->(for i in v; write(io, s[i]) end), sizehint=length(v))

#@ base/strings/basic.jl:195-196
getindex(s::AbstractString, v::AbstractVector{Bool}) =
    throw(ArgumentError("logical indexing not supported for strings"))

#@ base/strings/basic.jl:198-200
function get(s::AbstractString, i::Integer, default)
    checkbounds(Bool, s, i) ? (@inbounds s[i]) : default
end

#@ base/strings/basic.jl:204-205
checkbounds(::Type{Bool}, s::AbstractString, i::Integer) =
    1 ≤ i ≤ ncodeunits(s)::Int

#@ base/strings/basic.jl:206-207
checkbounds(::Type{Bool}, s::AbstractString, r::AbstractRange{<:Integer}) =
    isempty(r) || (1 ≤ minimum(r) && maximum(r) ≤ ncodeunits(s)::Int)

#@ base/strings/basic.jl:208-209
checkbounds(::Type{Bool}, s::AbstractString, I::AbstractArray{<:Real}) =
    all(i -> checkbounds(Bool, s, i), I)

#@ base/strings/basic.jl:210-211
checkbounds(::Type{Bool}, s::AbstractString, I::AbstractArray{<:Integer}) =
    all(i -> checkbounds(Bool, s, i), I)

#@ base/strings/basic.jl:217-217
string() = ""

#@ base/strings/basic.jl:218-218
string(s::AbstractString) = s

#@ base/strings/basic.jl:220-220
Vector{UInt8}(s::AbstractString) = unsafe_wrap(Vector{UInt8}, String(s))

#@ base/strings/basic.jl:222-222
Vector{T}(s::AbstractString) where {T<:AbstractChar} = collect(T, s)

#@ base/strings/basic.jl:227-227
convert(::Type{T}, s::T) where {T<:AbstractString} = s

#@ base/strings/basic.jl:228-228
convert(::Type{T}, s::AbstractString) where {T<:AbstractString} = T(s)::T

#@ base/strings/basic.jl:257-263
function (*)(s1::Union{AbstractChar, AbstractString}, ss::Union{AbstractChar, AbstractString}...)
    if _isannotated(s1) || any(_isannotated, ss)
        annotatedstring(s1, ss...)
    else
        string(s1, ss...)
    end
end

#@ base/strings/basic.jl:265-265
one(::Union{T,Type{T}}) where {T<:AbstractString} = convert(T, "")

#@ base/strings/basic.jl:270-270
_isannotated(S::Type) = S != Union{} && (S <: AnnotatedString || S <: AnnotatedChar)

#@ base/strings/basic.jl:271-271
_isannotated(s) = _isannotated(typeof(s))

#@ base/strings/basic.jl:308-317
function cmp(a::AbstractString, b::AbstractString)
    a === b && return 0
    (iv1, iv2) = (iterate(a), iterate(b))
    while iv1 !== nothing && iv2 !== nothing
        (c, d) = (first(iv1)::AbstractChar, first(iv2)::AbstractChar)
        c ≠ d && return ifelse(c < d, -1, 1)
        (iv1, iv2) = (iterate(a, last(iv1)), iterate(b, last(iv2)))
    end
    return iv1 === nothing ? (iv2 === nothing ? 0 : -1) : 1
end

#@ base/strings/basic.jl:335-335
==(a::AbstractString, b::AbstractString) = cmp(a, b) == 0

#@ base/strings/basic.jl:355-355
isless(a::AbstractString, b::AbstractString) = cmp(a, b) < 0

#@ base/strings/basic.jl:363-363
isless(a::Symbol, b::Symbol) = cmp(a, b) < 0

#@ base/strings/basic.jl:396-396
length(s::AbstractString) = @inbounds return length(s, 1, ncodeunits(s)::Int)

#@ base/strings/basic.jl:398-408
function length(s::AbstractString, i::Int, j::Int)
    @boundscheck begin
        0 < i ≤ ncodeunits(s)::Int+1 || throw(BoundsError(s, i))
        0 ≤ j < ncodeunits(s)::Int+1 || throw(BoundsError(s, j))
    end
    n = 0
    for k = i:j
        @inbounds n += isvalid(s, k)
    end
    return n
end

#@ base/strings/basic.jl:410-411
@propagate_inbounds length(s::AbstractString, i::Integer, j::Integer) =
    length(s, Int(i)::Int, Int(j)::Int)

#@ base/strings/basic.jl:445-445
thisind(s::AbstractString, i::Integer) = thisind(s, Int(i)::Int)

#@ base/strings/basic.jl:447-455
function thisind(s::AbstractString, i::Int)
    z = ncodeunits(s)::Int + 1
    i == z && return i
    @boundscheck 0 ≤ i ≤ z || throw(BoundsError(s, i))
    @inbounds while 1 < i && !(isvalid(s, i)::Bool)
        i -= 1
    end
    return i
end

#@ base/strings/basic.jl:501-501
prevind(s::AbstractString, i::Integer, n::Integer) = prevind(s, Int(i)::Int, Int(n)::Int)

#@ base/strings/basic.jl:502-502
prevind(s::AbstractString, i::Integer)             = prevind(s, Int(i)::Int)

#@ base/strings/basic.jl:503-503
prevind(s::AbstractString, i::Int)                 = prevind(s, i, 1)

#@ base/strings/basic.jl:505-514
function prevind(s::AbstractString, i::Int, n::Int)
    n < 0 && throw(ArgumentError("n cannot be negative: $n"))
    z = ncodeunits(s)::Int + 1
    @boundscheck 0 < i ≤ z || throw(BoundsError(s, i))
    n == 0 && return thisind(s, i)::Int == i ? i : string_index_err(s, i)
    while n > 0 && 1 < i
        @inbounds n -= isvalid(s, i -= 1)::Bool
    end
    return i - n
end

#@ base/strings/basic.jl:561-561
nextind(s::AbstractString, i::Integer, n::Integer) = nextind(s, Int(i)::Int, Int(n)::Int)

#@ base/strings/basic.jl:562-562
nextind(s::AbstractString, i::Integer)             = nextind(s, Int(i)::Int, 1)

#@ base/strings/basic.jl:563-563
nextind(s::AbstractString, i::Int)                 = nextind(s, i, 1)

#@ base/strings/basic.jl:565-575
function nextind(s::AbstractString, i::Int, n::Int)
    n < 0 && throw(ArgumentError("n cannot be negative: $n"))
    z = ncodeunits(s)::Int
    @boundscheck 0 ≤ i ≤ z || throw(BoundsError(s, i))
    n == 0 && return thisind(s, i)::Int == i ? i : string_index_err(s, i)
    while n > 0 && i < z
        @inbounds n -= isvalid(s, i += 1)::Bool
    end
    # saturate instead of overflowing for huge `n` such as `typemax(Int)`
    return n > typemax(Int) - i ? typemax(Int) : i + n
end

#@ base/strings/basic.jl:579-581
struct EachStringIndex{T<:AbstractString}
    s::T
end

#@ base/strings/basic.jl:582-582
keys(s::AbstractString) = EachStringIndex(s)

#@ base/strings/basic.jl:584-584
length(e::EachStringIndex) = length(e.s)

#@ base/strings/basic.jl:585-585
first(::EachStringIndex) = 1

#@ base/strings/basic.jl:586-586
last(e::EachStringIndex) = lastindex(e.s)

#@ base/strings/basic.jl:587-587
iterate(e::EachStringIndex, state=firstindex(e.s)) = state > ncodeunits(e.s) ? nothing : (state, nextind(e.s, state))

#@ base/strings/basic.jl:588-588
eltype(::Type{<:EachStringIndex}) = Int

#@ base/strings/basic.jl:620-620
isascii(c::Char) = bswap(reinterpret(UInt32, c)) < 0x80

#@ base/strings/basic.jl:621-621
isascii(s::AbstractString) = all(isascii, s)

#@ base/strings/basic.jl:622-622
isascii(c::AbstractChar) = UInt32(c) < 0x80

#@ base/strings/basic.jl:624-630
@inline function _isascii(code_units::AbstractVector{CU}, first, last) where {CU}
    r = zero(CU)
    for n = first:last
        @inbounds r |= code_units[n]
    end
    return 0 ≤ r < 0x80
end

#@ base/strings/basic.jl:633-640
@inline function  _isascii_chunks(chunk_size,cu::AbstractVector{CU}, first,last) where {CU}
    n=first
    while n <= last - chunk_size
        _isascii(cu,n,n+chunk_size-1) || return false
        n += chunk_size
    end
    return  _isascii(cu,last-chunk_size+1,last)
end

#@ base/strings/basic.jl:647-655
function isascii(cu::AbstractVector{CU}) where {CU <: Integer}
    # Note that String and SubString{String} assume this is :nothrow :foldable
    chunk_size = 1024
    chunk_threshold =  chunk_size + (chunk_size ÷ 2)
    first = firstindex(cu);   last = lastindex(cu)
    l = last - first + 1
    l < chunk_threshold && return _isascii(cu,first,last)
    return _isascii_chunks(chunk_size,cu,first,last)
end

#@ base/strings/basic.jl:659-673
function map(f, s::AbstractString)
    out = StringVector(max(4, sizeof(s)::Int÷sizeof(codeunit(s)::CodeunitType)))
    index = UInt(1)
    for c::AbstractChar in s
        c′ = f(c)
        isa(c′, AbstractChar) || throw(ArgumentError(
            "map(f, s::AbstractString) requires f to return AbstractChar; " *
            "try map(f, collect(s)) or a comprehension instead"))
        index + 3 > length(out) && resize!(out, unsigned(2 * length(out)))
        index += __unsafe_string!(out, convert(Char, c′), index)
    end
    resize!(out, index-1)
    sizehint!(out, index-1)
    return String(out)
end

#@ base/strings/basic.jl:675-681
function filter(f, s::AbstractString)
    out = IOBuffer(sizehint=sizeof(s))
    for c in s
        f(c) && write(out, c)
    end
    takestring!(out)
end

#@ base/strings/basic.jl:702-702
first(s::AbstractString, n::Integer) = @inbounds s[1:min(end, nextind(s, 0, n))]
