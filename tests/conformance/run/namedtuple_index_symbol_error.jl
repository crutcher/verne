# Indexing a NamedTuple by a name it lacks (#2044) is the FieldError of `getproperty`.
x = NamedTuple{(:a, :b), Tuple{Int64, Float64}}((1, 2.0))
println(x.a)
x[:c]
