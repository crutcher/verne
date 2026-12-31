# An import from the current module needs no second module name (#3054).
module A
x = 1
import .A: x as y
global y
y = 2
end
