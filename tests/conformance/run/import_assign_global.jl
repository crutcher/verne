# A global declaration keeps the import and its assignment error (#3054).
module A
const x = 7
end
import .A: x
global x
x = 8
println(x)
