# A weak global declaration cannot erase an explicit import.
module A
const vx = 7
end
import .A: vx
global vx
vx = 8
println(vx)
