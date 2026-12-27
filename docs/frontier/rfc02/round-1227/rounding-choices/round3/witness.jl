# The components come from the first column of the matrix in the QR test.
z = complex(-0.6,-0.8)
w = conj(z)
p = muladd(z,w,0.0)
println(VERSION, " operands=", (z,w), " result=", p, " isreal=", isreal(p))
try
    println("returned ",Float64(p))
catch e
    e isa InexactError || rethrow()
    println("threw ",typeof(e))
end
