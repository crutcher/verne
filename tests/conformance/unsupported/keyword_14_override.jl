# A keyword after forwarded arguments overrides the caller.
# Also needs keyword method definitions (#1851).
# Lifted by: #2045
pick(; x, y) = (x, y)
forward(; kw...) = pick(; kw..., x = 9)
println(forward(x = 3, y = 5))
