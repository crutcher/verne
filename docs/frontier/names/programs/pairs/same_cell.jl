# Two reexports of the same cell still see its next store.
module A
vx = 7
end
module B
import ..A: vx
export vx
end
module C
import ..A: vx
export vx
end
using .B, .C
A.vx = 8
println(vx)
