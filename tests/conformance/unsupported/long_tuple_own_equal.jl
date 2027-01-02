# `==` of tuples of 32 elements and more where the program gives `==` a method: Base's `_eq` of two `Any32`
# (`base/tuple.jl:593`) is a loop that takes a `Bool` or `missing` from each comparison, and a method of the program's
# may give any value. The prelude doesn't hold it yet (R1584).
# Lifted by: #4424
struct R <: Real
    x::Int
end
Base.:(==)(a::R, b::R) = a.x == b.x
long(x) = (x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, 1)
println(long(R(1)) == long(R(1)))
