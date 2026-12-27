# The path out of a cycle contributes a value.
module C
export vx
const vx = 7
end
module A
export vx
module B
using ..A
export vx
end
using .B, ..C
end
println(A.B.vx)
