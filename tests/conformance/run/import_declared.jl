# `global x` on a name that an import brought in changes nothing (#2354, #2525).
module M
x = 1
f(a) = 1
end
import .M: x, f
global x, f
println(x, " ", f === M.f)
