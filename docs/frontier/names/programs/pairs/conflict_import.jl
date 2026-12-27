# A conflicting second import is ignored.
module A
vx = 7
end
module B
vx = 8
end
import .A: vx
import .B: vx
println(vx)
