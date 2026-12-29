# Linux x86-64 bits/fenv.h. Observe the flags immediately after a call.
# Use a non-inlined call and warm each specialization first.
@assert Sys.islinux() && Sys.ARCH == :x86_64 && VERSION == v"1.14.0-rc2"
const mask = Cint(0x3d)
@noinline applied(x::Float64) = exp2(x)
@noinline unchanged(x::Float64) = x
@noinline function observe(fn::F, x::Float64) where F
    @assert ccall(:feclearexcept,Cint,(Cint,),mask) == 0
    y = fn(x)
    flags = ccall(:fetestexcept,Cint,(Cint,),mask)
    (y,flags)
end
for x in (1024.0, floatmax(), 1024.0, floatmax())
    @assert observe(unchanged,x) === (x, Cint(0))
    observe(applied,x)
    y, bits = observe(applied,x)
    @assert y === Inf && bits == (x == 1024.0 ? 0x20 : 0x29)
    println(x, " -> ", y, " flags 0x", string(bits,base=16))
end
