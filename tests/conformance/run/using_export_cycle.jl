# An export may have two paths back to one type, even around a cycle (#3054).
module A
export T
struct T end
end
module B
using ..A
export T
module C
using ..B
export T
end
using .C
end
using .B
println(T)
