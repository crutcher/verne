# The argument supplies the same type as the literal lower bound.
lower(::T) where T>:Int = T
println(lower(1))
