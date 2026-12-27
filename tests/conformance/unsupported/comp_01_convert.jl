# A typed comprehension converts each exact floating value to Int.
# Also needs typed vector storage and indexing.
# Lifted by: #2070
a = Int[x for x in (1.0, 2.0)]
println(typeof(a), " ", (a[1], a[2]))
