# `==` and `!=` of tuples and named tuples that hold a program's values, where the program gives `==` no
# method (#2992): rc1's element comparisons reach its generic `==(x, y) = x === y`, which the builtin's
# comparison is.
struct S
    x::Float64
end
mutable struct R
    x::Int
end
println((S(1.0),) == (S(1.0),))
println((S(0.0),) == (S(-0.0),))
println((S(NaN),) == (S(NaN),))
r = R(1)
println((r, 1) == (r, 1))
println((R(1),) == (R(1),))
println((a=S(1.0), b=2) == (a=S(1.0), b=2))
println(((S(1.0), 1), 2) == ((S(1.0), 1), 2))
println((S(1.0), 1) != (S(1.0), 2))
println((S(1.0),) == (S(1.0), 1))
println((S(1.0), 2) == (S(1.0), 2.0))
# A method of `isequal` alone: `==`'s element comparisons don't reach it.
struct K
    k::Int
end
Base.isequal(a::K, b::K) = a.k == -b.k
println((K(2),) == (K(-2),))
println((K(2), 1) == (K(2), 1))
