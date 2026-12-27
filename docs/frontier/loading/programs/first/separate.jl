module A
export token
token = 47
end
module B
export token
token = 47
end
using .A, .B
println(token)
