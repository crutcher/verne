# An import is read-only in the receiving module.
module A
vx = 7
end
import .A: vx
vx = 8
