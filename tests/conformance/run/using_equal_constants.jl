# Two equal constants make one offer (#3054).
module A
export x
const x = 34
end
module B
export x
const x = 34
end
using .A, .B
println(x)
