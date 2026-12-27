# Two implicit paths end at the same binding.
module A
export vx
const vx = 1
end
module B
using ..A
export vx
end
module C
using ..A
export vx
end
using .B, .C
println(vx)
