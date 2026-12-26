# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0042 is one program asking for Base.Iterators.product.
# which on the original calls selected iterators.jl:1148.

# base/iterators.jl:1124-1126
struct ProductIterator{T<:Tuple}
    iterators::T
end

# base/iterators.jl:1148
product(iters...) = ProductIterator(iters)

# Calls
println(product(1:0, 1:2).iterators)
println(product(1:1, 1:2).iterators)
println(product(-2:2, 1:2).iterators)
println(product(0:5, 1:2).iterators)
println(product(4:9, 1:2).iterators)
println(product(-5:-2, 1:2).iterators)
