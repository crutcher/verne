# `x isa AbstractArray` and `isa AbstractMatrix` (#2355): the wrapper's `N` is a value parameter, which
# the open store's decisions don't bind yet, and they never answer `false` (R2040).
# Lifted by: #2792
println((1:3) isa AbstractVector)
println((1:3) isa AbstractArray)
