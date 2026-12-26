# `round`, `trunc`, `floor` and `ceil` (#2609): of a Float64 by the mode's intrinsic (ties to even), of an
# integer itself, and to Int, Bool, Float64 and the integer types, as base/rounding.jl and float.jl define them.
for x in (2.5, -2.5, 3.5, 0.5, -0.5, 2.7, -2.7, 0.0, -0.0, 1e300, -1e-300, Inf, -Inf, 4503599627370497.0)
    println(x, " ", round(x), " ", trunc(x), " ", floor(x), " ", ceil(x))
end
println(round(NaN) != round(NaN), " ", floor(-NaN) != 0.0, " ", typeof(ceil(NaN)))
println(round(Int, 3.7), " ", trunc(Int, -3.7), " ", floor(Int, -3.2), " ", ceil(Int, 3.2), " ", round(Int, -0.5))
println(round(Integer, 2.5), " ", floor(Signed, 2.5), " ", typeof(round(Integer, 2.5)))
println(round(Bool, 0.6), " ", trunc(Bool, 0.9), " ", ceil(Bool, 0.2), " ", floor(Bool, 1.7))
println(round(Float64, 3), " ", trunc(Float64, 2.7), " ", floor(Float64, true), " ", typeof(ceil(Float64, 1)))
println(round(3), " ", round(true), " ", typeof(round(Int8(3))), " ", floor(0x05), " ", ceil(Int8(-3)))
println(round(Int8, 100), " ", trunc(UInt8, 0x0f), " ", typeof(floor(Int16, 7)), " ", round(Int64, true))
println(round(Int, 9.223372036854775e18), " ", trunc(Int, -9.223372036854775808e18))
x = round(Signed, 0x05); y = round(Unsigned, Int8(5)); z = round(Signed, true); w = round(Unsigned, 5)
println(x, " ", typeof(x), " ", typeof(y), " ", typeof(z), " ", typeof(w), " ", typeof(round(Integer, Int8(2))))
