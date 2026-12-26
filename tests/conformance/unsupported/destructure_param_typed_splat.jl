# A typed destructured parameter that takes the rest (#2079), `(a, b)::T...`.
# Lifted by: #2079
f((a, b)::Int...) = a + b
println(f(1, 2))
