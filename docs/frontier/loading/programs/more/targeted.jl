baremodule M
using Base
end
Base.include(M, "resources/payload.jl")
println(M.token)
println(isdefined(Main, :token))
