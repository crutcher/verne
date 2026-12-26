# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0571 is one program asking for basename.
# which on the original calls selected path.jl:330.

# base/path.jl:30
    splitdrive(path::String) = ("",path)

# base/path.jl:27-28
    @inline isseparator(c::Char) = c === '/'
    @inline isseparator(c::UInt8) = c === UInt8('/')

# base/some.jl:67
isnothing(x) = x === nothing

# base/some.jl:100
something(x::Nothing, y...) = something(y...)

# base/some.jl:102
something(x::Any, y...) = x

# base/strings/basic.jl:579-582
struct EachStringIndex{T<:AbstractString}
    s::T
end
keys(s::AbstractString) = EachStringIndex(s)

# base/array.jl:2747-2748
findlast(testf::Function, A::Union{AbstractArray, AbstractString}) =
    findprev(testf, A, last(keys(A)))

# base/strings/search.jl:671-682
function findprev(testf::Function, s::AbstractString, i::Integer)
    i = Int(i)
    z = ncodeunits(s) + 1
    0 ≤ i ≤ z || throw(BoundsError(s, i))
    i == z && return nothing
    @inbounds i == 0 || isvalid(s, i) || string_index_err(s, i)
    while i >= 1
        testf(@inbounds s[i]) && return i
        i = @inbounds prevind(s, i)
    end
    return nothing
end

# base/strings/basic.jl:586
last(e::EachStringIndex) = lastindex(e.s)

# base/path.jl:273-276
function splitdir(path::String)
    a, b = splitdrive(path)
    _splitdir_nodrive(a,b)
end

# base/path.jl:280-289
function _splitdir_nodrive(drive::String, path::String)::Tuple{String, String}
    lastsepind = findlast(isseparator, path)

    isnothing(lastsepind) && return drive, path

    dir = path[1:something(findprev(!isseparator, path, lastsepind), 1)]
    tail = path[nextind(path, lastsepind):end]

    return drive * dir, tail
end

# base/path.jl:330
basename(path::AbstractString) = splitdir(path)[2]

# Calls
println(basename(""))
println(basename("/"))
println(basename("."))
println(basename("a/b/"))
println(basename("/tmp/a.b.c"))
println(basename("../π"))
println(basename(".hidden"))
