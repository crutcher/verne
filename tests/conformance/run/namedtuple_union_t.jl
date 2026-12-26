# A NamedTuple type whose `T` is a union of tuple types (#2044): not a tuple datatype.
println(NamedTuple{(:a,), Tuple{Int64}})
NamedTuple{(:a,), Union{Tuple{Int64}, Tuple{Float64}}}
