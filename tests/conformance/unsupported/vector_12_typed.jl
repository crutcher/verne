# A typed literal converts an exact float to an integer.
# Lifted by: #2061
v = Int[4.0]
println(v[1], " ", typeof(v[1]))
