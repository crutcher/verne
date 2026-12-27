# `NamedTuple{names}{T}` checks `T<:Tuple` (#2044).
println(NamedTuple{(:a,)}{Tuple{Int64}})
NamedTuple{(:a,)}{Int64}
