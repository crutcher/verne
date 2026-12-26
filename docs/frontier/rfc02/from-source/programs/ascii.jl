# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D1008 is one program asking for ascii.
# which on the original calls selected strings/util.jl:1337.

# base/Base.jl:87
sizeof(s::String) = Core.sizeof(s)  # needed by gensym as called from simdloop

# base/strings/util.jl:1337-1342
function ascii(s::String)
    for i in 1:sizeof(s)
        @inbounds codeunit(s, i) < 0x80 || __throw_invalid_ascii(s, i)
    end
    return s
end

# Calls
println(ascii(""))
println(ascii("x"))
println(ascii("a b"))
println(ascii("xyz"))
println(ascii("42"))
