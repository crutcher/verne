# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0544 is one program asking for identity.
# which on the original calls selected operators.jl:590.

# base/operators.jl:590
identity(@nospecialize x) = x

# Calls
println(identity(""))
println(identity("a"))
println(identity("é"))
println(identity("ab cd"))
println(identity("βγ"))
println(identity("a\nb"))
