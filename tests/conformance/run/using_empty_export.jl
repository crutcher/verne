# An empty export cannot hide a real binding (#3054).
module A
export T
struct T end
end
module B
export T
end
using .A, .B
println(A.T)
