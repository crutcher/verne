# Each end in a two-index read uses its own dimension.
# Lifted by: #2728
m = [1 2 3; 4 5 6]
println(m[end, end - 1])
