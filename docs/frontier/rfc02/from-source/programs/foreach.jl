# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0044 is one program asking for foreach.
# which on the original calls selected abstractarray.jl:3300.

# base/abstractarray.jl:3300
foreach(f, itr) = (for x in itr; f(x); end; nothing)

# Calls
println(foreach(println, 1:1:0))
println(foreach(println, 1:2:1))
println(foreach(println, -3:2:3))
println(foreach(println, 4:-1:2))
println(foreach(println, 1:3:10))
