# The argument has its own binder. It adds no slot to the method.
# Lifted by: #1486
local_binder(::Tuple{T,T} where T) = 0
println(local_binder((1,1)))
