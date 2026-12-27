# Popping returns the last element and shortens the vector.
# Lifted by: #2060
v = Any[4, 7]
last = pop!(v)
println(last, " ", length(v))
