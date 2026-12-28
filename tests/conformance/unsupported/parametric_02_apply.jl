# Applying a type fills both occurrences of a shared variable.
# Lifted by: #1236 (R3020: a `UnionAll` value applied)
Twice = Tuple{T, T} where T
println(Twice{Int})
