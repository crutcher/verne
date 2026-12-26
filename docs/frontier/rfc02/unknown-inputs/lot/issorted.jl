# Empty and singleton, first and later inversions, ties, both
# signed extremes, and a complete traversal.
t001() = issorted(Int[])
t002() = issorted([0])
t003() = issorted([1, -1])
t004() = issorted([typemin(Int), -2, -2, 0, typemax(Int)])
t005() = issorted([-3, 0, 8, 9, 2])
t006() = issorted([1, 1])
# Supply the bounds-error helper for the generic reader. The iterator
# invariant rules out this path for the public call.
t007() = Int[][1]
