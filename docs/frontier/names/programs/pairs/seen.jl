# A type visible along two agreeing paths prints without a module prefix.
module A
export VT
struct VT end
end
module B
import ..A: VT
export VT
end
using .A, .B
println(A.VT)
