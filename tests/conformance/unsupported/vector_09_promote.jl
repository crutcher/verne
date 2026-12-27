# An integer and a float promote to Float64 in one literal.
# Lifted by: #2061
v = [2, 3.5]
println(eltype(v), " ", v[1])
