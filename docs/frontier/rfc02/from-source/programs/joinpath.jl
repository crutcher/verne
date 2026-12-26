# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0574 is one program asking for joinpath.
# which on the original calls selected path.jl:487.

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/number.jl:363
zero(x::Number) = oftype(x,0)

# base/number.jl:44
iszero(x) = x == zero(x) # fallback method

# base/strings/basic.jl:181
isempty(s::AbstractString) = iszero(ncodeunits(s)::Int)

# base/path.jl:27-28
    @inline isseparator(c::Char) = c === '/'
    @inline isseparator(c::UInt8) = c === UInt8('/')

# base/path.jl:200-223
function isabspath(path::String)
    isempty(path) && return false
    # Paths starting with "/" are considered absolute also on windows
    # This captures e.g. UNC paths, but does not guarantee a valid path.
    # Also note that isabspath(x) does not imply !isempty(splitdrive(x)[1])
    isseparator(codeunit(path, 1) ) && return true

    @static if Sys.iswindows()
        # the letter before : in e.g. "C:\" must be a valid drive letter.
        # This differs from `splitdrive`, where any non-separator single codeunit char is
        # accepted.
        firstsep = findfirst(isseparator, codeunits(path))
        if (!isnothing(firstsep) &&
            firstsep >= 3 &&
            codeunit(path, firstsep-1) == UInt(':')
        )
            for b in codeunits(path)[1:firstsep-2]
                !isdriveletter(b) && return false
            end
            return true
        end
    end
    return false
end

# base/tuple.jl:671
isempty(@nospecialize x::Tuple) = false

# base/array.jl:23
const AbstractVector{T} = AbstractArray{T,1}

# base/path.jl:487
joinpath(paths::AbstractString...)::String = joinpath(paths)

# base/path.jl:465-483
function joinpath(paths::Union{Tuple, AbstractVector})::String
    assertstring(x) = x isa AbstractString || throw(ArgumentError("path component is not a string: $(repr(x))"))

    isempty(paths) && throw(ArgumentError("collection of path components must be non-empty"))
    assertstring(paths[1])
    path = paths[1]
    for i in firstindex(paths)+1:lastindex(paths)
        p = paths[i]
        assertstring(p)
        if isabspath(p)
            path = p
        elseif isempty(path) || path[end] == '/'
            path *= p
        else
            path *= "/" * p
        end
    end
    return path
end

# Calls
println(joinpath("", ""))
println(joinpath("a", "a"))
println(joinpath("a", "b"))
println(joinpath("abc", "bc"))
println(joinpath("πβ", "π"))
println(joinpath("x", "xyz"))
