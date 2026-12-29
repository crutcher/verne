# All roots are calls on the regular domain. No execution of a diverging call is required.
t001() = Base._gcd(12, 18)
t002() = Base._gcd(-6, -10)
t003() = Base._gcd(7, typemin(Int64))
t004() = Base._gcd(-3, 8)
