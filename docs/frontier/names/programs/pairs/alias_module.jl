# A broad using of an alias exposes the module's own name.
module A end
const Other = A
module B
using ..Other
end
println(B.A)
