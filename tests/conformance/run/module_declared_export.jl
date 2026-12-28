# A module exports a global that it only declared, by `global z` or by a method that assigns it (#2525, #2910):
# the binding is the module's, so Main, which uses the module, reads the value once it is there.
module A
export z, w
global z
set() = (global z = 3)
twice(x) = 2x
f() = (global w = twice)
end
using .A
println(isdefined(A, :z), " ", isdefined(A, :w))
A.set()
A.f()
println(z, " ", A.z, " ", w(4))
module B
using ..A
w(x) = 5
end
println(B.w(1), " ", A.w(4))
