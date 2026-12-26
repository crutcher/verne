# An Any vector keeps the original type of each element.
# Lifted by: #2060
v = Any[1, 2.5]
println(typeof(v[1]), " ", typeof(v[2]))
