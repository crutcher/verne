# A warning about an undeclared source still leaves a link.
module A
module B
import ..A: vx
end
const vx = 7
end
println(A.B.vx)
