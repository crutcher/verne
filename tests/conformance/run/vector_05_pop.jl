# Popping returns the last element and shortens the vector.
v = Any[4, 7]
last = pop!(v)
println(last, " ", length(v))
