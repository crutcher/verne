# Both orders, the early return (including zero), both corrections,
# and conversion at the ends of the signed range.
t001() = hypot(0, 0)
t002() = hypot(1, typemin(Int))
t003() = hypot(typemax(Int), -1)
t004() = hypot(3, 4)
t005() = hypot(-4, 3)
t006() = hypot(9, -2)
t007() = hypot(-2, 9)
t008() = hypot(typemin(Int), typemax(Int))
# Exercise the other arms of the floating helper for its general proof.
t009() = hypot(Inf, 1.0)
t010() = hypot(1.0, Inf)
t011() = hypot(floatmax(Float64), floatmax(Float64))
t012() = hypot(floatmin(Float64), floatmin(Float64))
t013() = hypot(1.0e300, 1.0e298)
t014() = hypot(1.0e-300, 1.0e-302)
