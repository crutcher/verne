# The name offered by a relative using is implicit (#3054).
module A end
module C
using ..A
A = 21
end
println(C.A)
