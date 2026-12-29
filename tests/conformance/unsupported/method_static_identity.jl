# A matching type can have two representations. Julia returns Core.TypeofBottom.
# Lifted by: #2462
pinned(a::Type{T}, b::T) where T = T
println(pinned(Type{Union{}},Union{}))
