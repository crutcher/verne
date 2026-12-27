# A repeated union may need a different arm at every argument.
# Lifted by: #1485
tail(x::Union{Bool,T}...) where T = T
println(tail(true,1))
