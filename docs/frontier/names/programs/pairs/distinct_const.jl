# Different constant values make an implicit read ambiguous.
module A
export vx
const vx = 7
end
module B
export vx
const vx = 8
end
using .A, .B
println(vx)
