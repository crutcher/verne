# A direct export and its named reexport agree.
module A
export vx
const vx = 7
end
module B
import ..A: vx
export vx
end
using .A, .B
println(vx)
