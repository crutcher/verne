r = UInt(10):UInt(1):UInt(20)
println(Int.(collect(r)[3:-1:1]))
println(Int.(collect(r[3:-1:1])))
