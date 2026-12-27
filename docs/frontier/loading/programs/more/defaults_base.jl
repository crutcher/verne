baremodule M
using Base
end
println(isdefined(M, :include))
println(isdefined(M, :eval))
