# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0414 is one program asking for Base.Iterators.take.
# which on the original calls selected iterators.jl:815.

# base/iterators.jl:778-785
struct Take{I}
    xs::I
    n::Int
    function Take(xs::I, n::Integer) where {I}
        n < 0 && throw(ArgumentError("Take length must be non-negative"))
        return new{I}(xs, n)
    end
end

# base/iterators.jl:815
take(xs, n::Integer) = Take(xs, Int(n))

# Calls
println(take(1:1:0, 0).n)
println(take(1:2:1, 1).n)
println(take(-3:2:3, 2).n)
println(take(4:-1:2, 3).n)
println(take(1:3:10, 4).n)
