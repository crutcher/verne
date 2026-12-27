using LinearAlgebra, SparseArrays

function trial(a)
    A, x = sparse(reshape([a,-a], 2, 1)), [a,a]
    println("a=", a, " separate=", a*a + (-a)*a, " fused=", fma(-a,a,a*a))
    for T in (Float64, Int)
        try
            println(T, " ", mul!(zeros(T,1), transpose(A), x))
        catch e
            println(T, " ", e)
        end
    end
end
println(VERSION," have_fma=",Core.Compiler.have_fma(Float64))
trial(0.1)
trial(1+0x1p-27)
function direct(q)
    x, y = Float64(q), Float64(q*q-1)
    t = muladd(x,x,-1)
    println("muladd ", t, " exact ", t==y, " tolerance ", t≈y)
end
direct(1+1//BigInt(2)^30)
