# The module exports its own name through an alias (#3054).
module A end
const Other = A
module B
using ..Other
end
println(B.A)
