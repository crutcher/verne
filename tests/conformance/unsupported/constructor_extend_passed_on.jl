# One on a type that the used module only passes on, with an import and an export (#2910): it is A's type.
# Lifted by: #2910
module A
export P
struct P
    a::Int
end
end
module B
import ..A: P
export P
end
println(A.P(4).a)
module C
using ..B
P(x::String) = P(9)
end
println(C.P === A.P, " ", A.P("a").a)
