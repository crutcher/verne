# A re-export points to the same mutable global after assignment (#3054).
module A
export x
x = 1
end
module B
import ..A: x
export x
end
using .A, .B
A.x = 32
println(x)
