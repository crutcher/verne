# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0423 is one program asking for Base.Iterators.flatmap.
# which on the original calls selected iterators.jl:1422.

# base/generator.jl:32-35
struct Generator{I,F}
    f::F
    iter::I
end

# base/iterators.jl:56
# In Main, Base.Generator → Generator.
map(f, arg, args...) = Generator(f, arg, args...)

# base/iterators.jl:1262-1264
struct Flatten{I}
    it::I
end

# base/iterators.jl:1292
flatten(itr) = Flatten(itr)

# base/iterators.jl:1422
flatmap(f, c...) = flatten(map(f, c...))

# Calls
println(flatmap(x -> (x,), 1:0).it.iter)
println(flatmap(x -> (x,), 1:1).it.iter)
println(flatmap(x -> (x,), -2:2).it.iter)
println(flatmap(x -> (x,), 0:5).it.iter)
println(flatmap(x -> (x,), 4:9).it.iter)
println(flatmap(x -> (x,), -5:-2).it.iter)
