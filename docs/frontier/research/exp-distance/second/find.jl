# Julia's test grid omits the region just below the least normal.
# Put the critic's residual there and scan a small fixed neighborhood.
@assert VERSION == v"1.14.0-rc2" && Sys.ARCH == :x86_64
@noinline actual(x::Float64) = exp2(x)
function search(center)
    unit = BigFloat(2)^1074
    worst, arg = 0.0, center
    for i in -8192:8192
        x = center + i * eps(center)
        err = Float64((actual(x)-exp2(BigFloat(x)))*unit)
        if abs(err)>abs(worst)
            worst, arg = err, x
        end
    end
    if center == -1022.0 - 1/256 - 207/131072
        @assert reinterpret(UInt64,arg) == 0xc08ff00b3c00164e && worst < -0.760673
    end
    println(worst, " at ", arg, " -> ", actual(arg))
    println("0x", string(reinterpret(UInt64,arg),base=16), " -> 0x",
        string(reinterpret(UInt64,actual(arg)),base=16))
end
search(-1022.0 - 207/131072)
for offset in (207/131072, prevfloat(1/512), -1/512, -207/131072)
    search(-1022.0 - 1/256 + offset)
end
