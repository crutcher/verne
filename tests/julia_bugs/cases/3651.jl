using Statistics
r = 0x00:0x10:0x10
println(var(collect(r)) == 128)
println(var(r) == 128)
