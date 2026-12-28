# A singleton pins its parameter, even for a non-leaf or bottom (#1503).
object_type(::Type{T}) where T = T
println(object_type(Int))
println(object_type(Integer))
println(object_type(Union{}))
println(object_type(Tuple{Int, Bool}))
