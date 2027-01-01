# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/strings/substring.jl:47-47
function raw_substring end

#@ base/strings/substring.jl:120-120
@propagate_inbounds view(s::AbstractString, r::AbstractUnitRange{<:Integer}) = SubString(s, r)

#@ base/strings/substring.jl:121-121
@propagate_inbounds maybeview(s::AbstractString, r::AbstractUnitRange{<:Integer}) = view(s, r)

#@ base/strings/substring.jl:122-122
@propagate_inbounds maybeview(s::AbstractString, args...) = getindex(s, args...)

#@ base/strings/substring.jl:208-208
string(a::String)            = String(a)

#@ base/strings/substring.jl:215-231
@inline function __unsafe_string!(out, c::Char, offs::Integer) # out is a (new) String (or StringVector)
    x = bswap(reinterpret(UInt32, c))
    n = ncodeunits(c)
    GC.@preserve out begin
        unsafe_store!(pointer(out, offs), x % UInt8)
        n == 1 && return n
        x >>= 8
        unsafe_store!(pointer(out, offs+1), x % UInt8)
        n == 2 && return n
        x >>= 8
        unsafe_store!(pointer(out, offs+2), x % UInt8)
        n == 3 && return n
        x >>= 8
        unsafe_store!(pointer(out, offs+3), x % UInt8)
    end
    return n
end

#@ base/strings/substring.jl:233-237
@assume_effects :nothrow @inline function __unsafe_string!(out, s::String, offs::Integer)
    n = sizeof(s)
    GC.@preserve s out unsafe_copyto!(pointer(out, offs), pointer(s), n)
    return n
end

#@ base/strings/substring.jl:245-249
@assume_effects :nothrow @inline function __unsafe_string!(out, s::Symbol, offs::Integer)
    n = sizeof(s)
    GC.@preserve s out unsafe_copyto!(pointer(out, offs), unsafe_convert(Ptr{UInt8},s), n)
    return n
end

#@ base/strings/substring.jl:252-252
@assume_effects :foldable :nothrow string(a::Union{Char, String, Symbol}...) = _string(a...)

#@ base/strings/substring.jl:287-287
@assume_effects :foldable repeat(s::String, r::BitInteger) = @invoke repeat(s::String, r::Integer)

#@ base/strings/substring.jl:322-322
getindex(s::AbstractString, r::AbstractUnitRange{<:Integer}) = SubString(s, r)
