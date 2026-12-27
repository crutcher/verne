module A
export vx
global vx
end
using .A
export vx
module B
using ..Main
end
using .B
isdefined(B, :vx)
@eval A vx = 1
