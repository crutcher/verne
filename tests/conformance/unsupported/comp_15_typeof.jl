# Empty typeof results have element type DataType both at top level and in a function.
# Also needs empty typed vectors and inference for an empty result.
# Lifted by: #2071
inside() = typeof([typeof(x) for x in Int[]])
println(typeof([typeof(x) for x in Int[]]))
println(inside())
