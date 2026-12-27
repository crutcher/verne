# A string and an integer share an Any element type.
# Lifted by: #2061
v = ["a", 2]
println(eltype(v), " ", v[2])
