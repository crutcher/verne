# A relative using contributes the module's self-export, with no binding for its alias (#3054).
module A end
const Alias = A
module C
using ..Alias
end
println(isdefined(C, :Alias))
println(isdefined(C, :A), " ", isconst(C, :A))
