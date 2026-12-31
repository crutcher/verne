# Two paths with the same alias can reach one mutable global (#3054).
module A
x = 38
end
module B
import ..A: x as a
export a
end
module C
using ..A: x as a
export a
end
using .B, .C
println(a)
