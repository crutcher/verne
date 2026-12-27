module M
const K = 1
load = include
begin
    load("new_value.jl")
    println(K)
end
println(K)
end
