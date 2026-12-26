# A `Vararg` written in a program (#2611): `Vararg{T}` isn't a value yet, so neither is a tuple type that
# holds one, open or not; rc1 answers `DataType` for this one, a tuple type with a free variable.
# Lifted by: #2611
T = TypeVar(:T)
println(typeof(Tuple{Int, Vararg{T}}))
