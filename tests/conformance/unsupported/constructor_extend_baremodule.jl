# One in a `baremodule`, on a type that Core exports (#2910).
# Lifted by: #2910
println(1)
baremodule M
Int8(x::String) = 3
end
println(Int8("a"), " ", Int8(4))
