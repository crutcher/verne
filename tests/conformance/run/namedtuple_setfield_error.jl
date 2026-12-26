# A NamedTuple is immutable (#2044): assigning a field is setfield!'s error, naming it NamedTuple.
x = NamedTuple{(:a, :b), Tuple{Int64, Float64}}((1, 2.0))
println(x.a)
x.a = 2
