# Property destructuring in a parameter, `(; a, b)`: `(; a, b) = x` runs (#2661), and so does `f((a, b))` (#2079).
# Lifted by: #3714
f((; a, b)) = a + b
println(f((b = 1, a = 2)))
