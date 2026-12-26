# Only values that pass the filter contribute to the element type.
# Also needs vector storage and indexing.
# Lifted by: #2071
a = [-x for x in (1, 2.0) if x < 2]
println(typeof(a), " ", a[1])
