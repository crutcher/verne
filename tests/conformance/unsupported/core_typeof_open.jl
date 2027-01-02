# Lifted by: #1236
# `Core.Typeof` of a `where` type is its own `Type{…}`, a type around an open one that isn't held yet.
println(Core.Typeof(Tuple{T} where T))
