# Empty, first mismatch, loop exit on exhaustion and late mismatch.
t001() = issubset(Int[], 5)
t002() = issubset([1], 2)
t003() = issubset([-1, -1, -1], -1)
t004() = issubset([2, 2, 1], 2)
# The generic loop proof can also ask for an index outside the vector.
t005() = Int[][1]
