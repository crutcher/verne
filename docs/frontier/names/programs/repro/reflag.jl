module A
export vx
const vx = 11
end
module B
using ..A
export vx
end
module C
using ..B
end
@eval B import ..C: vx
@eval C export vx
println(C.vx)
