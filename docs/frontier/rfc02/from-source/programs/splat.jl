# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0560 is one program asking for splat.
# which on the original calls selected operators.jl:1351.

# base/operators.jl:1367-1370
struct Splat{F} <: Function
    f::F
    Splat(f) = new{Core.Typeof(f)}(f)
end

# base/operators.jl:1351
splat(f) = Splat(f)

# Calls
println(splat(-).f(4, 2))
println(splat(+).f(4, 2))
println(splat(*).f(4, 2))
println(splat(/).f(4, 2))
println(splat(==).f(4, 2))
