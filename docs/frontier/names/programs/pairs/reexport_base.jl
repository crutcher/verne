# Reexporting the same Base function preserves earlier calls.
module X
import Base: +
export +
end
f(x) = x + 1
println(f(3))
using .X
println(f(3))
