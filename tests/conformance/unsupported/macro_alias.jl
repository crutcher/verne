# Lifted by: #1448
# Julia 1.14.0-rc2 prints true.
using Base: @isdefined as @inbounds
x = 17
println(@inbounds x)
