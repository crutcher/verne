# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0921 is one program asking for reverseind.
# which on the original calls selected strings/basic.jl:744.

# base/strings/basic.jl:744
reverseind(s::AbstractString, i::Integer) = thisind(s, ncodeunits(s)-i+1)

# Calls
println(reverseind("a", 1))
println(reverseind("abc", 1))
println(reverseind("abc", 3))
println(reverseind("abc", 2))
println(reverseind("βa", 1))
println(reverseind("aβ", 1))
