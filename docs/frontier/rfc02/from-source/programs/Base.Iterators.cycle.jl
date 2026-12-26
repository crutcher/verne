# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0419 is one program asking for Base.Iterators.cycle.
# which on the original calls selected iterators.jl:1058.

# base/iterators.jl:1023-1025
struct Cycle{I}
    xs::I
end

# base/iterators.jl:1058
cycle(xs) = Cycle(xs)

# Calls
println(cycle("").xs)
println(cycle("a").xs)
println(cycle("é").xs)
println(cycle("ab cd").xs)
println(cycle("βγ").xs)
println(cycle("a\nb").xs)
