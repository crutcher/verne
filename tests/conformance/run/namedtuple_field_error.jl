# A name a NamedTuple lacks (#2044): a FieldError, naming the type by its name and the fields it has.
x = NamedTuple{(:a, :b), Tuple{Int64, Float64}}((1, 2.0))
println(x.a)
x.c
