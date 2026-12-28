# `Ref(x)` builds a `Base.RefValue` of `x`'s type (refvalue.jl), which Verne doesn't have yet (#3206):
# refused, R1591.
# Lifted by: #3206
println(1)
r = Ref(5)
println(r[])
