# A third offer equal to the first cannot undo ambiguity (#3054).
module A
export T
struct T end
end
module B
export T
struct T end
end
module C
import ..A: T
export T
end
using .A, .B, .C
println(A.T)
