# A module Main uses exports a name Base exports too (#2354, layer 2): reading it is ambiguous, and rc1's
# `UndefVarError` adds that Base has the name.
module C
export sin
sin = 5
end
using .C
println(sin)
