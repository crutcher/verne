# `==` of tuples of 32 elements and more where the program gives `Base.argtail` a method (R1584): the loop in Base's own method
# (`base/tuple.jl:593`) doesn't call it, and the recursion that the prelude holds does, through `tail`. rc2 prints
# `false`.
# Lifted by: #4424
struct R <: Real
    x::Int
end
Base.argtail(x::R, rest...) = ()
long(x) = (x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x)
println((long(R(1))..., 2) == (long(R(1))..., 3))
