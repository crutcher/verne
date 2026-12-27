# These are two assertions about the very same power in test/math.jl.
# Measure the spacing of their targets and check each tolerance in Julia.
a, b = 2.2844135865398217e222, 2.2844135865231613e222
x = prevfloat(1.0)^(-Int64(2)^62)
tight(t) = isapprox(t, a, atol=2eps(a))
loose(t) = isapprox(t, b)
println("Target distance in floats = ", reinterpret(Int64, a) - reinterpret(Int64, b))
for (label, y) in (("Power", x), ("Line 1697 target", a), ("Line 1703 target", b))
    println(label, " ", y, " tight=", tight(y), " loose=", loose(y))
end
