# Two keyword splats keep the first key positions and the last values.
# Also needs keyword method definitions (#1851).
# Lifted by: #2045
capture(; kw...) = (; kw...)
left = (z = 1, b = 2)
right = (z = 3, a = 4)
println(capture(; left..., right...))
