# Pushing onto an empty vector returns that same vector.
# Lifted by: #2060
v = []
result = push!(v, 9)
println(result === v, " ", v[1])
