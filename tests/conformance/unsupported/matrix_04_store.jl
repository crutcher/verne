# A write by row and column changes the same slot read by a linear index.
# Lifted by: #2728
m = [1 2 3; 4 5 6]
m[1, 2] = 9
println(m[3])
