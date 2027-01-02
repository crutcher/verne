# `==` of tuples of 32 elements and more where the program gives `Base._eq_missing` a method (R1584): the loop in Base's own method
# (`base/tuple.jl:593`) doesn't call it, and the recursion that the prelude holds does. rc2 prints `missing`.
# Lifted by: #4424
Base._eq_missing(a::Tuple{}, b::Tuple{}) = 5
long(x) = (x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x)
println(long(missing) == long(missing))
