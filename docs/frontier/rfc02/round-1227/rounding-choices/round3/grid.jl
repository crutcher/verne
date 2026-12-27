# Finite grids declared in PLAN.md. Compare records in the two output files.
using SparseArrays
function search(io)
    As = [sparse(1:m,ones(Int,m),ones(m),m,1) for m in 1:200]
    for k in 2:100, j in 1:k-1
        B = sparse(ones(Int,j), 1:j, ones(j), 1,k)
        for m in 1:200
            A = As[m]
            println(io, "S ",m," ",k," ",j," ",SparseArrays.estimate_mulsize(A,B))
        end
    end
    for d in 23:308, i in -2:2
        x = nextfloat(parse(Float64,"5e$(d-1)"), i)
        println(io, "R ",d," ",i," ",iszero(round(x;digits=-d)))
    end
    inv = Base.Math.LogBo256INV(Val(:ℯ), Float64)
    for k in (-1,53,106), i in -1:1
        x = nextfloat((256k-0.5)/inv, i)
        z = muladd(x,inv,0x1.8p52)
        println(io, "E ",k," ",i," ",(reinterpret(UInt64,z)%Int32)>>8," ",expm1(x))
    end
end
open(search, ARGS[1], "w")
