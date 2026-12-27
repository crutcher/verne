# An abstract lower bound lets a repeated variable cover unrelated types.
# Lifted by: #2450
Both = Tuple{T, T} where T>:Integer
println((1, "a") isa Both)
