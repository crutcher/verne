# `function f end` on a name that an import brought in keeps the import (#2354, #2910): later methods are its function's.
import Base: length
function length end
println(length === Base.length, " ", length((1, 2)))
module M
f(x) = 1
end
import .M: f
function f end
f(x::Int) = 2
println(f === M.f, " ", f(1), " ", f("a"))
