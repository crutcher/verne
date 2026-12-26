# The reducer changes at lengths 1, 2, 16 and 1025. Include both
# comparisons, ties, the short loop, a full block and a pairwise split.
t001() = minimum(Int[])
t002() = minimum([-3])
t003() = minimum([1, 2])
t004() = minimum([2, 1, 1, -7])
t005() = minimum([4, 3, 2, 1, 0, -1, -2, -3, -4, -5, -6, -7, -8, -9, -10, -11])
t006() = minimum(fill(2, 1025))
# The generated getindex lemma also admits an arbitrary out-of-range index.
t007() = Int[][1]
