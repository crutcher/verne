# One with a static parameter, on an alias of a type with a parameter (#2910).
# Lifted by: #2910
println(1)
Vector(x::T, y::T) where {T} = (x, y)
println(Vector(1, 2))
println(Vector === Base.Vector)
