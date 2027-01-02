# `==` of tuples of 32 elements and more where the program gives `Base._eq` a method for shorter ones (R1584): the loop in Base's own method
# (`base/tuple.jl:593`) doesn't call it, and the recursion that the prelude holds does. rc2 prints `true`.
# Lifted by: #4424
struct R <: Real
    x::Int
end
Base._eq(a::Tuple{R}, b::Tuple{R}) = false
long(x) = (x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x)
println(long(R(1)) == long(R(1)))
