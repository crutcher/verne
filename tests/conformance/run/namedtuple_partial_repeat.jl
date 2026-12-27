# `NamedTuple{(:a, :a)}` is made, its names unchecked; called, rc1 checks them (#2044).
P = NamedTuple{(:a, :a)}
println(P)
P((1, 2))
