# Tuples of 32 elements and more that hold values of the program's types, compared by `==` and `<` (#4638): Base's methods
# for two `Any32` are loops over the same comparisons. Methods that the program gives Base's functions don't matter
# where one of the arguments must be of its own type.
struct R <: Real
    x::Int
end
Base.:(<)(a::R, b::R) = a.x < b.x
Base.zero(::Type{R}) = R(0)
long(x) = (x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x)
println((long(R(1))..., 2) == (long(R(1))..., 2))
println((long(R(1))..., 2) == (long(R(1))..., 3))
println((long(R(1))..., 2) < (long(R(1))..., 3))
println((long(R(1))..., 3) < (long(R(1))..., 2))
println(long(R(1)) < long(R(2)))
println(long(R(2)) < long(R(1)))
println(long(R(1)) < (long(R(1))..., 1))
println((long(R(1))..., 1) < long(R(1)))
println((R(1), long(missing)...) == (R(1), long(missing)...))
println((R(1), long(missing)...) == (R(2), long(missing)...))
println((R(1), long(missing)...) < (R(1), long(missing)...))
println((R(1), long(missing)...) < (R(2), long(missing)...))
println(zero(R))
