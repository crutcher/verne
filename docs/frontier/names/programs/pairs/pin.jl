# An explicit choice survives a later conflicting broad using.
module A
export vx
const vx = 7
end
module B
export vx
const vx = 8
end
using .A: vx
using .B
println(vx)
