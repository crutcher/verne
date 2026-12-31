# The path fails before Julia checks the alias (#3054).
module A
x = 1
end
using .A.x: y as @z
