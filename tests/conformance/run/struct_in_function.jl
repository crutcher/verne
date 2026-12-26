# A `struct` inside a function is the same validation error as a `module` there (#2353), even when the
# function is never called.
println(1)
g(x) = (struct S end; x)
println(2)
