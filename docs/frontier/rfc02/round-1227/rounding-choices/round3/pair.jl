pair(z,w) = Float64(muladd(z,w,0.0))
function test(z,w)
    try
        pair(z,w)
    catch e
        e isa InexactError || rethrow()
        e
    end
end
for (a,b) in ((0.6,0.8),(-0.6,-0.8),(3.0,4.0),(1+0x1p-27,1+0x1p-27))
    z, w = complex(a,b), complex(a,-b)
    println(muladd(z,w,0.0)," ",test(z,w))
end
println(findall(j -> test(complex(1+2.0^-j,1+2.0^-j),complex(1+2.0^-j,-1-2.0^-j)) isa InexactError, 1:52))
