# A parameter `::Type{<:Union{}}` takes `Union{}` alone, and any other argument is no match (#4424).
f(::Type{<:Union{}}) = 1
println(f(Union{}))
try f(Vector{Int}) catch; println("none") end
g(::Type{<:Union{}}) = 1
g(x::Int) = 2
println(g(3), " ", g(Union{}))
try g(Int) catch; println("none") end
try g(1.5) catch; println("none") end
