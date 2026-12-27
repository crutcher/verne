using LinearAlgebra
function gram(a,b)
    M = [a -b; b a]
    try
        mul!(Diagonal(zeros(2)), transpose(M), M)
    catch e
        e isa ArgumentError || rethrow()
        e
    end
end
println(VERSION, " ", Core.Compiler.have_fma(Float64))
for (a,b) in ((0.6,0.8),(0.1,0.1),(1+0x1p-27,1+0x1p-27),(3.0,4.0))
    println(a, " ", b, " ",gram(a,b)," fma=",fma(a,b,-(a*b)))
end
