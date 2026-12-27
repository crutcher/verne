# An explicit matrix element type converts the entries.
# Lifted by: #2728
m = Int[1 2.0; 3 4]
println(typeof(m[1, 2]))
