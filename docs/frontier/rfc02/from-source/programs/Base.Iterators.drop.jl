# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0415 is one program asking for Base.Iterators.drop.
# which on the original calls selected iterators.jl:871.

# base/iterators.jl:837-844
struct Drop{I}
    xs::I
    n::Int
    function Drop(xs::I, n::Integer) where {I}
        n < 0 && throw(ArgumentError("Drop length must be non-negative"))
        return new{I}(xs, n)
    end
end

# base/iterators.jl:871
drop(xs, n::Integer) = Drop(xs, Int(n))

# Calls
println(drop(1:1:0, 0).n)
println(drop(1:2:1, 1).n)
println(drop(-3:2:3, 2).n)
println(drop(4:-1:2, 3).n)
println(drop(1:3:10, 4).n)
