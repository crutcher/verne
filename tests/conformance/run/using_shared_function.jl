# The same function is visible by both paths (#3054).
module A
export f
f() = 1
end
module B
import ..A: f
export f
end
using .A, .B
println(typeof(A.f))
