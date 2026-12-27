# Indexed assignment returns the original float but stores an integer.
# Lifted by: #2061
v = [1]
result = (v[1] = 4.0)
println(result, " ", v[1])
