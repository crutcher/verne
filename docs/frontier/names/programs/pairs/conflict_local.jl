# A local binding wins over a conflicting import.
module A
vx = 7
end
vx = 8
import .A: vx
println(vx)
