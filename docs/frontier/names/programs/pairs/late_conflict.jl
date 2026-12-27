# A later using can make an earlier unambiguous read fail.
module A
export vx
const vx = 7
end
module B
export vx
const vx = 8
end
using .A
println(vx)
using .B
println(vx)
