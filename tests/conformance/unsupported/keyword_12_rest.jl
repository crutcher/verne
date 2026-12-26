# Rest keywords exclude the declared keyword.
# Also needs keyword method definitions (#1851).
# Lifted by: #2045
extras(; x, rest...) = (length(rest), rest[:a], rest[:b])
println(extras(a = 2, x = 7, b = 3))
