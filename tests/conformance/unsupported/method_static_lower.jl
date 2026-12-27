# Here T is determined, but the lower bound can influence a covariant read.
# Lifted by: #1485
lower(::T) where T>:Int = T
println(lower(1))
