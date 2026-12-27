using LinearAlgebra
function result(a)
    M = transpose(reshape([a,-a],2,1))
    try
        only(mul!(zeros(Int,1), M, [a,a]))
    catch e
        e isa InexactError || rethrow()
        e
    end
end
println(VERSION, " ", Core.Compiler.have_fma(Float64))
for a in (0.1,1+0x1p-27,1.0)
    println(a," ",result(a))
end
println(findall(j -> result(1+2.0^(-j)) isa InexactError, 1:52))
