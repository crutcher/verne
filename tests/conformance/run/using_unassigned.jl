# A module Main uses exports a global it declared and never assigned (#2354, layer 2; #2844): the `using`
# goes on, and the name holds nothing.
module A
export z
global z
end
using .A
println(isdefined(A, :z))
