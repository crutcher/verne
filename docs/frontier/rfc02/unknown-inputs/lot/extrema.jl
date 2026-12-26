# Empty, singleton, both directions, ties, the short loop, the SIMD
# loop and both halves of a recursive split.
t001() = extrema(Int[])
t002() = extrema([typemin(Int)])
t003() = extrema([1, 2])
t004() = extrema([2, 1, 1, -7, 9, 9])
t005() = extrema([4, 3, 2, 1, 0, -1, -2, -3, -4, -5, -6, -7, -8, -9, -10, -11])
t006() = extrema(fill(2, 1025))
t007() = extrema([1, 1, 2, 5, 3, 0, -2, 3, -7, 2, 11, 1, 0, -3, 9])
# The generic array reader also needs an out-of-range path.
t008() = Int[][1]
