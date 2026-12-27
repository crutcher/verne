module A
export token
token = 47
end
module B
import ..A: token
export token
end
using .A, .B
println(token)
A.token = 48
println(token)
