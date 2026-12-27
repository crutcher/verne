# A signature's curly with any name as its head (#2088): lowering reads `Vector` and applies
# `Core.apply_type`, and the method is defined (#2058), but eval has no array values yet, so the call's
# vector literal is refused.
# Lifted by: #2061
println(0)
f(x::Vector{Int}) = length(x)
println(f([1, 2]))
