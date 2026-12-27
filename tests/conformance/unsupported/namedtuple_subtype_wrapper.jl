# `S <: NamedTuple`, its outer variable `names` a value parameter, which the open store's decisions don't
# bind yet (R2040).
# Lifted by: #2792
P = NamedTuple{(:a,)}
println(1)
println(P <: NamedTuple)
