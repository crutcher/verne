baremodule M
using Base
include(path) = (println("method"); Core.eval(M, :(const K = 2)))
const K = 1
begin
    include("new_value.jl")
    println(K)
end
println(K)
end
