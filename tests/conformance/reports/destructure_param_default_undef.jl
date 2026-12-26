# A default that reads a destructured name (#2079): the method with fewer arguments has no such
# local, so it reads the global, which is undefined.
f((a, b), c = a) = c
println(f((1, 2), 3))
f((1, 2))
