# Forwarded arguments override a keyword written before the splat.
# Also needs keyword method definitions (#1851).
# Lifted by: #2045
pick(; x, y) = (x, y)
forward(; kw...) = pick(; x = 9, kw...)
println(forward(x = 3, y = 5))
