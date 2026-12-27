# A named import can supply an export.
module A
const vx = 7
end
module B
import ..A: vx
export vx
end
using .B
println(vx)
