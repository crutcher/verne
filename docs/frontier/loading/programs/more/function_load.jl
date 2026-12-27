function load()
    token = 7
    include("resources/payload.jl")
    println(token)
    println(isdefined(Main, :token))
end
load()
println(token)
