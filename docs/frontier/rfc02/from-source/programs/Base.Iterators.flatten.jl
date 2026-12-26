# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0031 is one program asking for Base.Iterators.flatten.
# which on the original calls selected iterators.jl:1292.

# base/iterators.jl:1262-1264
struct Flatten{I}
    it::I
end

# base/iterators.jl:1292
flatten(itr) = Flatten(itr)

# Calls
println(flatten((1:0, 1:2)).it)
println(flatten((1:1, 1:2)).it)
println(flatten((-2:2, 1:2)).it)
println(flatten((0:5, 1:2)).it)
println(flatten((4:9, 1:2)).it)
println(flatten((-5:-2, 1:2)).it)
