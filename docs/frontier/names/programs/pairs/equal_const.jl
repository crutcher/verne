# Equal constants from different bindings give one value.
module A
export vx
const vx = 7
end
module B
export vx
const vx = 7
end
using .A, .B
println(vx)
