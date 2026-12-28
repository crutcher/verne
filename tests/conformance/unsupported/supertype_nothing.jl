# A struct under `nothing`: rc1's lowering takes it for `Any`, where an abstract type's is an error; Verne
# refuses both (R4810, #3249).
# Lifted by: #3257
println(1)
struct R <: nothing end
println(supertype(R))
