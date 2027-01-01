# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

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

#@ base/strings/basic.jl:721-721
last(s::AbstractString, n::Integer) = @inbounds s[max(1, prevind(s, ncodeunits(s)+1, n)):end]

#@ base/strings/basic.jl:744-744
reverseind(s::AbstractString, i::Integer) = thisind(s, ncodeunits(s)-i+1)

#@ base/strings/basic.jl:759-759
repeat(s::AbstractString, r::Integer) = repeat(String(s)::String, r)

#@ base/strings/basic.jl:774-774
(^)(s::Union{AbstractString,AbstractChar}, r::Integer) = repeat(s, r)

#@ base/strings/basic.jl:788-791
struct CodeUnits{T,S<:AbstractString} <: DenseVector{T}
    s::S
    CodeUnits(s::S) where {S<:AbstractString} = new{codeunit(s),S}(s)
end

#@ base/strings/basic.jl:793-793
sizeof(s::CodeUnits{T}) where {T} = ncodeunits(s.s) * sizeof(T)

#@ base/strings/basic.jl:794-794
size(s::CodeUnits) = (ncodeunits(s.s),)

#@ base/strings/basic.jl:795-795
elsize(s::Type{<:CodeUnits{T}}) where {T} = sizeof(T)

#@ base/strings/basic.jl:796-796
@propagate_inbounds getindex(s::CodeUnits, i::Int) = codeunit(s.s, i)

#@ base/strings/basic.jl:797-797
IndexStyle(::Type{<:CodeUnits}) = IndexLinear()

#@ base/strings/basic.jl:798-798
checkbounds(::Type{Bool}, s::CodeUnits, i::Integer) = checkbounds(Bool, s.s, i)

#@ base/strings/basic.jl:800-800
dataids(s::CodeUnits) = dataids(s.s)

#@ base/strings/basic.jl:805-805
cconvert(::Type{Ptr{T}},    s::CodeUnits{T}) where {T} = cconvert(Ptr{T}, s.s)

#@ base/strings/basic.jl:806-806
cconvert(::Type{Ptr{Int8}}, s::CodeUnits{UInt8}) = cconvert(Ptr{Int8}, s.s)

#@ base/strings/basic.jl:808-808
similar(::Type{<:CodeUnits{T}}, dims::Dims) where {T} = similar(Array{T}, dims)

#@ base/strings/basic.jl:829-829
codeunits(s::AbstractString) = CodeUnits(s)

#@ base/strings/basic.jl:831-842
function _split_rest(s::AbstractString, n::Int)
    lastind = lastindex(s)
    i = try
        prevind(s, lastind, n)
    catch e
        e isa BoundsError || rethrow()
        _check_length_split_rest(length(s), n)
    end
    last_n = SubString(s, nextind(s, i), lastind)
    front = s[begin:i]
    return front, last_n
end
