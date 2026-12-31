# A dotted import also needs a module for each step before the last (#3054).
module A
x = 1
end
import .A.x.y
