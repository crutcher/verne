# `S <: T` with an open type and a value that isn't a type (#2044): rc1's `TypeError`.
println(NamedTuple <: NamedTuple)
NamedTuple{(:a,)} <: 1
