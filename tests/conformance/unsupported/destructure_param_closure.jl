# A closure that captures a destructured parameter's name (#2079): Verne doesn't capture an enclosing
# function's variables yet (#1658).
# Lifted by: #1658
adder((a, b)) = (y -> a + b + y)
println(adder((1, 2))(3))
