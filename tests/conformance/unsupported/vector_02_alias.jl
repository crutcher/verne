# An indexed write is visible through a second name for the vector.
# Lifted by: #2060
v = Any[3]
other = v
other[1] = 8
println(v[1])
