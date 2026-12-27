# An empty integer range with division in the body gives a vector of Float64.
# Also needs vector storage and inference for an empty result.
# Lifted by: #2071
println(typeof([x / 2 for x in 1:0]))
