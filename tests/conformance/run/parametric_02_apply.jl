# Applying a type fills both occurrences of a shared variable.
Twice = Tuple{T, T} where T
println(Twice{Int})
