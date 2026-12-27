# A selective using does not authorize adding methods by bare name.
module A
vf() = 1
end
using .A: vf
vf(x) = x
