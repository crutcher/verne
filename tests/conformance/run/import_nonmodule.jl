# An import path before a colon reports the keyword that began it (#3054).
module A
x = 7
end
import .A.x: y
