# Julia's parse and tryparse of Float64 from text (#2612): spaces, signs, hex floats, inf and nan, the
# correctly rounded value, and every failure (bad text, overflow, underflow) as nothing or one error.
println(parse(Float64, "1.5"))
println(parse(Float64, " -2.25e3 "))
println(parse(Float64, "+.5"), " ", parse(Float64, "5."))
println(parse(Float64, "0x1p-2"), " ", parse(Float64, "0X1.8P1"))
println(parse(Float64, "inf"), " ", parse(Float64, "-Infinity"), " ", parse(Float64, "NaN"))
println(parse(Float64, "0.1") + parse(Float64, "0.2"))
println(parse(Float64, "1e23"), " ", parse(Float64, "2.5e-324"), " ", parse(Float64, "1.7976931348623157e308"))
println(parse(Float64, "-0") === -0.0)
println(typeof(parse(Float64, "3")))
s = "x12.75y"
println(parse(Float64, SubString(s, 2, 6)) * 2)
println(tryparse(Float64, "1e400"))
println(tryparse(Float64, "1e-400"))
println(tryparse(Float64, "1_0"), " ", tryparse(Float64, ""), " ", tryparse(Float64, "1.5f0"))
println(tryparse(Float64, "6.02e23"))
for x in (0.1, 1/3, 5e-324, 1.0e16, -123.456, floatmax(Float64), 1.0000000000000002)
    println(parse(Float64, repr(x)) === x)
end
total = 0.0
for t in ("1.5", "x", "2.5", "1e999")
    v = tryparse(Float64, t)
    if v !== nothing
        global total += v
    end
end
println(total)
