module A
const vf = 1
end
using .A: vf
vf(x) = x
