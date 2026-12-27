# A later export reaches a user that has already looked.
module A
const vx = 7
module B
using ..A
end
println(isdefined(B, :vx))
export vx
end
println(A.B.vx)
