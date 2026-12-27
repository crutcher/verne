# Mixed numbers widen the element type to Real and preserve the first result as an Int.
# Also needs vector storage and indexing.
# Lifted by: #2071
a = [-x for x in (1, 2.0)]
println(typeof(a), " ", (a[1], a[2]))
