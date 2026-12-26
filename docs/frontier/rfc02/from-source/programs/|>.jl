# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0032 is one program asking for |>.
# which on the original calls selected operators.jl:986.

# base/operators.jl:986
|>(x, f) = f(x)

# Calls
println(|>(0, -))
println(|>(-1, -))
println(|>(1, +))
println(|>(42, -))
println(|>(typemin(Int), -))
println(|>("ab", length))
println(|>("π", length))
