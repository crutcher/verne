# A rename must preserve whether a name is a macro.
module A
vx = 7
end
using .A: vx as @other
println(1)
