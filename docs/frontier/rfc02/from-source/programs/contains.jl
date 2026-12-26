# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0986 is one program asking for contains.
# which on the original calls selected strings/util.jl:152.

# base/strings/util.jl:152
contains(haystack::AbstractString, needle) = occursin(needle, haystack)

# Calls
println(contains("", ""))
println(contains("a", "a"))
println(contains("a", "b"))
println(contains("abc", "bc"))
println(contains("πβ", "π"))
println(contains("x", "xyz"))
