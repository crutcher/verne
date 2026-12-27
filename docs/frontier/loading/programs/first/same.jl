module A
export token
const token = 47
end
module B
export token
const token = 47
end
using .A, .B
println(token)
