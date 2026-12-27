# A named tuple literal with a splat or a pair among its elements, which rc1 builds by `Base.merge` (#1239 C6).
# Lifted by: #2045
println(1)
x = (b = 2,)
println((a = 1, x...))
