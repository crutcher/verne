# A's loader puts x in A. A host that can only run a file in B must
# refuse the call before asking for that file (#3029).
# Lifted by: #2355
module A
end
baremodule B
using Base
import ..A: include
include("../multi/include_binding/x.jl")
end
println(isdefined(A, :x), " ", isdefined(B, :x))
