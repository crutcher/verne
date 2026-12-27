# Applying a type fills both occurrences of a shared variable.
# Lifted by: #2450
Twice = Tuple{T, T} where T
println(Twice{Int})
