# The first diagonal succeeds only after two lookup singletons widen to
# DataType. Taking a later arm could expose the wrong value for S.
# Lifted by: #1485
widened(x::Union{T,Q}, y::Union{Q,S}, z::T) where {S,Q,T} = T
println(widened(Int,1,Bool))
