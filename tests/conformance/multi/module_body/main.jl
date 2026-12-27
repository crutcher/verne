module M
include("m.jl")
end
println(M.z)
println(isdefined(Main, :z))
