# A constructor that a program adds to a type of Base's is a method of that type, beside the type's own
# (#2910): `Int8(5)` stays 5, since Base's method for an `Int64` is more specific, and `Int8` is still
# Base's. rc1 warns on stderr that the name wasn't imported.
# Lifted by: #2910
println(Int8(4))
Int8(x) = 7
println(Int8(5))
println(Int8 === Base.Int8)
println(Int8("a"))
