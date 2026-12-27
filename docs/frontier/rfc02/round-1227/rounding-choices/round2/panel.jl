# Fixed before execution. Each function returns the predicate tested by
# Julia 1.14.0-rc1. T is Float64, func is fma, and ≈ uses isapprox.
# test/math.jl, lines 319, 331, 344–347 and 1214–1221 respectively.
t001() = isequal(floatmin(Float64)*hypot(1.368423059742933,1.3510496552495361),
                 hypot(floatmin(Float64)*1.368423059742933,floatmin(Float64)*1.3510496552495361))
t002() = isapprox(sin(Float64(pi)), 0.0, atol=eps(Float64))
t003() = issubnormal(sech(711.0))
t004() = atan(1235.2341234,-2.5) === Float64(pi)-(atan(abs(1235.2341234 / -2.5))-1.2246467991473531772E-16)
# test/math.jl, lines 1575–1580, 1597 and 1613.
t005() = fma(floatmax(Float64),nextfloat(1.0),-floatmax(Float64)) === 3.991680619069439e292
t006() = fma(0x1.8p-999,0x1.0000000000001p1000,-nextfloat(0.0)) === 0x1.8000000000001p1
# test/math.jl, lines 1680, 1684, 1831 and 1880.
t007() = 0.9999999955206014^-1.0e8 == 1.565084574870928
t008() = 8.758520413376658e-5^70.55863059215994 == 5.052076767078296e-287
t009() = sqrt(0x1.0000000000003p-1022) === 0x1.0000000000001p-511
# test/numbers.jl, line 1776.
t010() = div(0.3,0.01) == 29.0
