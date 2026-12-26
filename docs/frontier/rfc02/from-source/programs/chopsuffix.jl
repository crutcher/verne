# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0991 is one program asking for chopsuffix.
# which on the original calls selected strings/util.jl:334.

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/number.jl:363
zero(x::Number) = oftype(x,0)

# base/number.jl:44
iszero(x) = x == zero(x) # fallback method

# base/strings/basic.jl:181
isempty(s::AbstractString) = iszero(ncodeunits(s)::Int)

# base/strings/util.jl:334-342
function chopsuffix(s::Union{String, SubString{String}},
                    suffix::Union{String, SubString{String}})
    if !isempty(suffix) && endswith(s, suffix)
        astart = ncodeunits(s) - ncodeunits(suffix) + 1
        @inbounds SubString(s, firstindex(s), prevind(s, astart))
    else
        SubString(s)
    end
end

# Calls
println(chopsuffix("", ""))
println(chopsuffix("a", "a"))
println(chopsuffix("a", "b"))
println(chopsuffix("abc", "bc"))
println(chopsuffix("πβ", "π"))
println(chopsuffix("x", "xyz"))
