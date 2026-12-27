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
println(C.vx)
try
    println(Base.binding_module(C, :vx))
catch e
    println(e)
end
@eval A const vx = 12
println(C.vx)
