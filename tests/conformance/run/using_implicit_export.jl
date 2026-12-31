# An implicit import can be exported in turn (#3054).
module A
export T
struct T end
end
module B
using ..A
export T
end
using .B
println(A.T)
