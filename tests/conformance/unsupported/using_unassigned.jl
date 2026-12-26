# A module Main uses exports a global it declared and never assigned (#2354, layer 2). Main's `using` of a
# module with an export bound to nothing is refused, as a later assignment could make it a function or a
# type, which would print by its bare name.
# Lifted by: #2844
module A
export z
global z
end
using .A
println(isdefined(A, :z))
