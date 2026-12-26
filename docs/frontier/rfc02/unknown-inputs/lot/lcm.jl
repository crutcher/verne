# Zero in either position, signs, both directions through the binary gcd
# loop, and the only overflow after promotion.
t001() = lcm(false, typemin(Int))
t002() = lcm(true, 0)
t003() = lcm(true, 1)
t004() = lcm(true, -12)
t005() = lcm(true, 17)
t006() = lcm(true, typemin(Int))
