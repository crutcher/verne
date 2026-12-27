# One on a type of Base's that the used module exports again, with no binding of its own (#2910).
# Lifted by: #2910
module B
export Int8
end
println(Int8(4))
module C
using ..B
Int8(x::String) = 9
end
println(C.Int8 === Int8, " ", Int8("a"))
