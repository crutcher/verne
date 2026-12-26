# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0336 is one program asking for bswap.
# which on the original calls selected int.jl:462.

# base/int.jl:462-463
# In Main, bswap_int → Core.Intrinsics.bswap_int.
bswap(x::Union{Int16, UInt16, Int32, UInt32, Int64, UInt64, Int128, UInt128}) =
    Core.Intrinsics.bswap_int(x)

# Calls
println(bswap(0))
println(bswap(1))
println(bswap(-1))
println(bswap(2))
println(bswap(-7))
println(bswap(42))
println(bswap(typemin(Int)))
println(bswap(typemax(Int)))
