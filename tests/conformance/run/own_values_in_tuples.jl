# Tuples that hold values of the program's types under Base's, or its functions, compared (#4638): Base's methods for
# tuples run, and a method that the prelude lacks counts only if its signature could take the arguments.
struct R <: Real
    x::Int
end
f = x -> x + 1
g(x) = x
println((R(1),) == (R(1),))
println((R(1),) == (R(2),))
println((R(1),) != (R(1),))
println((1, R(1), "a") == (1, R(1), "a"))
println((R(1),) == (R(1), R(1)))
println((f, 1) == (f, 1))
println((f, 1) == (f, 2))
println((f, 1) == (g, 1))
println(isequal((g,), (g,)))
println(isequal((g, 1), (g, 2)))
println((a = f, b = 1) == (a = f, b = 1))

# Tuples of 32 elements and more: `_eq` of two `Any32` is a loop over the same comparisons.
long(x) = (x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, 1)
println(long(R(1)) == long(R(1)))
println(long(R(1)) == long(R(2)))
println(long(f) == long(f))
