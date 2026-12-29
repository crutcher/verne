# Property destructuring in a parameter (#3717), `(; a, b)`.
# Lifted by: #3717
f((; a, b)) = a + b
println(f((b = 1, a = 2)))
