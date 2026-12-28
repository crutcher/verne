# One in Main, on a type that a module Main uses exports (#2910): it is A's type still.
# Lifted by: #2910
module A
export S
struct S
    a::Int
end
end
using .A
println(S(4).a)
S(x::String) = S(9)
println(A.S("a").a, " ", S === A.S)
