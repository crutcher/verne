# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0746 is one program asking for something.
# which on the original calls selected some.jl:102, some.jl:100.

# base/some.jl:100
something(x::Nothing, y...) = something(y...)

# base/some.jl:102
something(x::Any, y...) = x

# Calls
println(something(0))
println(something(1))
println(something(-1))
println(something(nothing, 3))
println(something(nothing, -1))
println(something(nothing, 0))
