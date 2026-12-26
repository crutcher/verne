# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0560 is one program asking for Base.Splat.
# which on the original calls selected operators.jl:1371.

# base/operators.jl:1367-1370
struct Splat{F} <: Function
    f::F
    Splat(f) = new{Core.Typeof(f)}(f)
end

# base/operators.jl:1371
(s::Splat)(args) = s.f(args...)

# Calls
println(Splat(+)((1,2,3)))
println(Splat(+)((0,0,0)))
println(Splat(+)((-1,0,1)))
println(Splat(+)((9,3,2)))
println(Splat(+)((3,3,-1)))
