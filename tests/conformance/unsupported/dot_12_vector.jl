# A scalar pairs with every entry of a vector and preserves its shape.
# Also needs vector storage, length and indexing.
# Lifted by: #2093
twice(x) = 2 * x
v = twice.(1:2)
y = (+).(v, 10)
println(typeof(y), " ", length(y), " ", (y[1], y[2]))
