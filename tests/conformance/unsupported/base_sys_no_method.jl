# A function of Base.Sys (#3152) that no method applies to: rc1's `Sys.iswindows` has BinaryPlatforms'
# `iswindows(::AbstractPlatform)` too, which Verne doesn't hold, so its `MethodError` would list fewer
# candidates than rc1's. Refused (R1583).
# Lifted by: #3152
println(Sys.iswindows())
try
    Sys.iswindows(1)
catch e
    println(typeof(e))
end
