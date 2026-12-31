# Two exporters can offer a single type (#3054).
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
