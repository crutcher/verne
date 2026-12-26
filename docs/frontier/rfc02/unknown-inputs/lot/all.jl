# The predicate is a number. Only the empty input avoids calling it.
t001() = all(0, Int[])
t002() = all(1, [typemin(Int)])
t003() = all(-3, [0, 1])
# Include both outcomes of the reader used to fetch the first item.
t004() = [1][1]
t005() = Int[][1]
