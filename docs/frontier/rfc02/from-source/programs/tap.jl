# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0562 is one program asking for tap.
# which on the original calls selected operators.jl:1423.

# base/operators.jl:1423
tap(f) = x -> (f(x); x)

# Calls
println((tap(-))(0))
println((tap(+))(0))
println((tap(println))(0))
println((tap(typeof))(0))
println((tap(string))(0))
