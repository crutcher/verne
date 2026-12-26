# An update at end changes the last element.
# Lifted by: #2060
v = Any[4, 7]
v[end] += 2
println(v[1], " ", v[2])
