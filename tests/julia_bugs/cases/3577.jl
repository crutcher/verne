z = Complex{UInt8}(3, 1)
println(z / 2 == 1.5 + 0.5im)
println(2 \ z == 1.5 + 0.5im)
