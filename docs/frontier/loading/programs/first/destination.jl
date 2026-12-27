module A
end
baremodule B
using Base
import ..A: include
include("value.jl")
end
println(isdefined(A, :token))
println(isdefined(B, :token))
