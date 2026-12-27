# A child imports its parent's name and the parent imports another name back.
module A
const vx = 7
module B
import ..A: vx
const vy = vx
end
using .B: vy
end
println(A.vy)
