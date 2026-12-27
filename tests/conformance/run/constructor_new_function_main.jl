# `function S end` in Main makes a new function where a module Main uses exports a type `S` (#2910): the type
# is A's still, and prints with its module then (#2844). A method of a function's name is a new function's too.
module A
export S, T, g
struct S end
struct T end
g(x) = 0
end
using .A
println(S, " ", T, " ", typeof(g))
function S end
S(x::Int) = "Main's"
println(S(1), " ", S === A.S, " ", A.S, " ", T)
g(x::Int) = 1
println(g(1), " ", A.g(1))
