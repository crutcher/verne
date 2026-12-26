# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0990 is one program asking for chopprefix.
# which on the original calls selected strings/util.jl:281.

# base/strings/util.jl:281-288
function chopprefix(s::Union{String, SubString{String}},
                    prefix::Union{String, SubString{String}})
    if startswith(s, prefix)
        SubString(s, 1 + ncodeunits(prefix))
    else
        SubString(s)
    end
end

# Calls
println(chopprefix("", ""))
println(chopprefix("a", "a"))
println(chopprefix("a", "b"))
println(chopprefix("abc", "bc"))
println(chopprefix("πβ", "π"))
println(chopprefix("x", "xyz"))
