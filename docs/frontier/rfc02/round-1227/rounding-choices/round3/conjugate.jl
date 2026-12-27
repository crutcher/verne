# Compute a real squared magnitude with Julia's complex multiply-add.
energy(z) = Float64(muladd(z, conj(z), 0.0))
parts(z) = muladd(z, conj(z), 0.0)
function probe(z)
    try
        energy(z)
    catch e
        e isa InexactError || rethrow()
        e
    end
end
println(VERSION," have_fma=",Core.Compiler.have_fma(Float64))
for z in (complex(0.6,0.8),complex(-0.6,-0.8),complex(3.0,4.0),complex(1+0x1p-27,1+0x1p-27))
    a,b = reim(z)
    println(z, " => ",probe(z)," value=",parts(z)," separate=",a*(-b)+(b*a)," fused=",fma(a,-b,b*a))
end
println(findall(j -> probe(complex(1+2.0^-j,1+2.0^-j)) isa InexactError, 1:52))
