# `typemax` and `typemin` (#2605): each integer type's, Bool's, Char's and Float64's, as base/int.jl,
# bool.jl, char.jl and float.jl define them; of a number, its type's; `floatmax` and `floatmin` of Float64.
for T in (Int8, Int16, Int32, Int64, Int128, UInt8, UInt16, UInt32, UInt64, UInt128, Bool, Char, Float64)
    println(T, " ", typemax(T), " ", typemin(T))
    println(repr(typemax(T)), " ", repr(typemin(T)))
    println(typeof(typemax(T)), " ", typeof(typemin(T)))
end
println(typemax(Int8(3)), " ", typemin(0x05), " ", typemax(true), " ", typemin(1.5), " ", typemax(-7))
println(typemax(Int) + 1 == typemin(Int), " ", typemin(Int8) - Int8(1), " ", typemax(UInt8) + 0x01)
println(floatmax(Float64), " ", floatmin(Float64), " ", floatmax(), " ", floatmin(), " ", floatmax(2.5))
println(-floatmax() > -Inf, " ", floatmin() / 2 > 0.0, " ", floatmax() * 2)
println(repr(typemin(String)), " ", repr(typemin("abc")), " ", (typemin(Int):typemin(Int)+5)[2:1])
