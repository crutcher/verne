# An empty interval, both choices, equality, duplicates and back edges.
t001() = searchsortedlast(Int[], 0)
t002() = searchsortedlast([1], 0)
t003() = searchsortedlast([1], 1)
t004() = searchsortedlast([1, 1, 3, 5], 1)
t005() = searchsortedlast([1, 2, 3, 4], 6)
t006() = searchsortedlast([4, 1, 2, 5], 3)
# The generic loop replay also needs a bounds failure for an arbitrary
# midpoint. The search invariant will rule out this path at entry.
t007() = Int[][1]
