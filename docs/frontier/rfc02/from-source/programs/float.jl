# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0298 is one program asking for float.
# which on the original calls selected float.jl:367.

# base/float.jl:367
float(x) = AbstractFloat(x)

# Calls
println(float(Int32(0)))
println(float(Int32(1)))
println(float(Int32(-1)))
println(float(Int32(7)))
println(float(Int32(-2147483648)))
println(float(Int32(2147483647)))
