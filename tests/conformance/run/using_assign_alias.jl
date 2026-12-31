# The diagnostic names the destination spelling (#3054).
module A
x = 1
end
using .A: x as y
global y
y = 40
println(y)
