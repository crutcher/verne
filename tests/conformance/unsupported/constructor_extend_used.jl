# One on a type that a module of the program's exports, in a module that uses it (#2910): it is M's type still.
# Lifted by: #2910
module M
export P
struct P
    a::Int
end
end
println(M.P(4).a)
module N
using ..M
P(x::String) = P(9)
end
println(M.P("a").a, " ", M.P(4).a, " ", N.P === M.P)
