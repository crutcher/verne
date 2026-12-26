# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0572 is one program asking for splitext.
# which on the original calls selected path.jl:351.

# base/path.jl:30
    splitdrive(path::String) = ("",path)

# base/path.jl:27-28
    @inline isseparator(c::Char) = c === '/'
    @inline isseparator(c::UInt8) = c === UInt8('/')

# base/some.jl:67
isnothing(x) = x === nothing

# base/strings/search.jl:343-354
function findnext(testf::Function, s::AbstractString, i::Integer)
    i = Int(i)
    z = ncodeunits(s) + 1
    1 ≤ i ≤ z || throw(BoundsError(s, i))
    @inbounds i == z || isvalid(s, i) || string_index_err(s, i)
    e = lastindex(s)
    while i <= e
        testf(@inbounds s[i]) && return i
        i = @inbounds nextind(s, i)
    end
    return nothing
end

# base/strings/basic.jl:204-205
checkbounds(::Type{Bool}, s::AbstractString, i::Integer) =
    1 ≤ i ≤ ncodeunits(s)::Int

# base/path.jl:351-368
function splitext(path::String)::Tuple{String, String}
    drive, p = splitdrive(path)
    lastdot = findlast('.', p)
    if !isnothing(lastdot)
        # No separator after the last dot
        if isnothing(findnext(isseparator, p, lastdot))
            # No separator just before the last dot
            prev = prevind(p, lastdot)
            if checkbounds(Bool, p, prev)
                if !isseparator(p[prev])
                    return drive * p[1:prev], p[lastdot:end]
                end
            end
        end
    end

    return (path, "")
end

# Calls
println(splitext(""))
println(splitext("/"))
println(splitext("."))
println(splitext("a/b/"))
println(splitext("/tmp/a.b.c"))
println(splitext("../π"))
println(splitext(".hidden"))
