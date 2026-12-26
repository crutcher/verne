# A NamedTuple type whose names and field types differ in number (#2044).
println(NamedTuple{(:a,), Tuple{Int64}})
NamedTuple{(:a,), Tuple{Int64, Int64}}
