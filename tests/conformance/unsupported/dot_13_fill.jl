# Assigning a scalar with .= fills and returns the destination.
# Also needs mutable vectors and indexing.
# Lifted by: #2093
twice(x) = 2 * x
v = twice.(1:2)
result = (v .= 7)
println(result === v, " ", (v[1], v[2]))
