# A float in the second row converts an integer in the first row.
# Lifted by: #2728
m = [1 2; 3 4.5]
println(m[1, 1], " ", typeof(m[1, 1]))
