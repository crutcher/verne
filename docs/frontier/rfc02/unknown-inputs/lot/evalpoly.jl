# Bounds failure at zero, then zero, one and several Horner steps.
t001() = evalpoly(2, Int[])
t002() = evalpoly(0, [7])
t003() = evalpoly(-3, [2, 4])
t004() = evalpoly(typemax(Int), [1, 2, 3, 4])
