# Distinct constants can denote one type (#3054).
module A
export T
struct T end
end
module B
import ..A
const T = A.T
export T
end
using .A, .B
println(A.T)
