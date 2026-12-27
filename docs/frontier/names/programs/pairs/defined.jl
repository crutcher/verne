# A guard, an empty cell and a filled cell have different histories.
module A
export vx
global vx
end
module B
using ..A
end
println(isdefined(B, :vx))
A.vx = 1
println(isdefined(B, :vx))
