# `import` and `using M: x` (#2354, layer 3): each binds a name to another module's binding, read on each
# read (a later assignment there is seen), by its own name or by `as`. `import A.b` binds `b`, `import A`
# of a top module does nothing where the module sees it already, and `import Base as B` binds `B`. The same
# import again does nothing.
module A
x = 1
y = 2
const z = 3
end
using .A: x
import .A: y as w
import .A.z
import .A.z as zz
println(x, " ", w, " ", z, " ", zz)
A.x = 10
println(x)
using .A: x
import .A: x
println(x)
using Base: first, tail
import Base: reverse as rev, string
println(first((1, 2)), " ", rev((1, 2)), " ", string(3), " ", tail((1, 2)))
println(isconst(Main, :first), " ", isdefined(Main, :rev))
import Base
import Base as B
println(B.first((5, 6)))
module User
import ..A: y
using ..A: z as zed
println(y, " ", zed)
end
