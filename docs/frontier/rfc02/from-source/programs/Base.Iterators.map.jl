# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0404 is one program asking for Base.Iterators.map.
# which on the original calls selected iterators.jl:56.

# base/generator.jl:32-35
struct Generator{I,F}
    f::F
    iter::I
end

# base/iterators.jl:56
# In Main, Base.Generator → Generator.
map(f, arg, args...) = Generator(f, arg, args...)

# Calls
println(map(-, 1:0).iter)
println(map(-, 1:1).iter)
println(map(-, -2:2).iter)
println(map(-, 0:5).iter)
println(map(-, 4:9).iter)
println(map(-, -5:-2).iter)
