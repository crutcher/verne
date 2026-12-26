# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0031 is one program asking for NamedTuple.
# which on the original calls selected boot.jl:1019.

# base/boot.jl:1019-1020
# In Main, eval → Core.eval.
Core.eval(Core, :(NamedTuple{names}(args::Tuple) where {names} =
             $(Expr(:splatnew, :(NamedTuple{names,typeof(args)}), :args))))

# Calls
println(NamedTuple{(:a,)}((0,)).a)
println(NamedTuple{(:a,)}((1,)).a)
println(NamedTuple{(:a,)}((-1,)).a)
println(NamedTuple{(:a,)}((2,)).a)
println(NamedTuple{(:a,)}((-7,)).a)
println(NamedTuple{(:a,)}((42,)).a)
println(NamedTuple{(:a,)}((typemin(Int),)).a)
println(NamedTuple{(:a,)}((typemax(Int),)).a)
