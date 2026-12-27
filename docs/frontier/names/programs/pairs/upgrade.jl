# Importing the same name upgrades method extension rights.
module A
vf() = 1
end
using .A: vf
import .A: vf
vf(x) = x
println(A.vf(7))
