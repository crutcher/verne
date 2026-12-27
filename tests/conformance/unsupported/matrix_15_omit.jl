# Two indices suffice when the last dimension has size one.
# Lifted by: #2728
m = [1 2; 3 4;;;]
println(size(m), " ", m[2, 1])
