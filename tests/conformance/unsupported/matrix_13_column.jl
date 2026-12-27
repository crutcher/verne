# A final double semicolon preserves a single column.
# Lifted by: #2728
m = [1; 2;;]
println(size(m))
