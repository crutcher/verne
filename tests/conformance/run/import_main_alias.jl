# A module alias imported from Main keeps its spelling (#3054).
module A end
const Alias = A
module C
import ..Alias
end
println(C.Alias, " ", isdefined(C, :A))
