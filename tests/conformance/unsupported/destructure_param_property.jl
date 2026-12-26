# Property destructuring in a parameter (#2079), `(; a, b)`: Verne refuses `(; a, b) = x` too (#2661).
# Lifted by: #2661
f((; a, b)) = a + b
println(f((b = 1, a = 2)))
