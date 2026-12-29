using LinearAlgebra
@assert VERSION == v"1.14.0-rc2" && Sys.WORD_SIZE == 64
n = 2^53
left, right = [1,1], [n+1,-n]
late = Float64(sum(big.(right))) / 2
early = (1.0*Float64(n+1) - 1.0*Float64(n)) / 2
@assert reinterpret(UInt64,late) == 4602678819172646912
@assert reinterpret(UInt64,early) == 0
stock = left \ right
@assert stock === late
println("Stock ",stock,", late ",late,", early ",early)
