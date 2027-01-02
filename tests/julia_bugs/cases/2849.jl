a = UInt(5):UInt(10)
b = UInt(1):UInt(3):UInt(20)
println(Int.(intersect(collect(a), collect(b))))
println(Int.(collect(intersect(a, b))))
