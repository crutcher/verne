baremodule M
using Base
x = @inbounds 7
end
println(M.x)
