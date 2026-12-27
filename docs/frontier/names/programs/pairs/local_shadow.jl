# A local assignment replaces an earlier implicit resolution.
module A
export vx
const vx = 1
end
using .A
println(vx)
vx = 7
println(vx, " ", A.vx)
