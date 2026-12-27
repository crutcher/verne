module A
export token
token = 47
end
module B
using ..A
export token
end
using .B
println(token)
