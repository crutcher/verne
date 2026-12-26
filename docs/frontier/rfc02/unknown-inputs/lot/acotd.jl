# Reciprocal infinity, the two reductions, the polynomial and the tiny tail.
t001() = acotd(0)
t002() = acotd(1)
t003() = acotd(-1)
t004() = acotd(2)
t005() = acotd(-2)
t006() = acotd(3)
t007() = acotd(-3)
t008() = acotd(134217728)
t009() = acotd(-134217729)
# The proof follows atan for arbitrary Float64 bits. Include its other
# two reductions so it need not assume a bound on the reciprocal.
t010() = atan(1.5)
t011() = atan(3.0)
