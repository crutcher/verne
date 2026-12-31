# An explicit import of a Base function can be re-exported without ambiguity (#3054).
module M
import Base: first
export first
end
using .M
println(first((1, 2)))
