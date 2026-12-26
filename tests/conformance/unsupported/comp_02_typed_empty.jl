# An empty typed comprehension keeps its declared element type.
# Also needs typed vector storage.
# Lifted by: #2070
println(typeof(Float64[x for x in 1:0]))
