# Empty, first element, loop, alias, and both directions of mismatch.
t001() = length(Int[] -% Int[])
t002() = ([1] -% [2])[1]
t003() = ([1, 2, 3] -% [4, 2, 1])[2]
t004() = let a = [1, 2]; (a -% a)[2] end
t005() = length(Int[] -% [1])
t006() = length([1] -% Int[])
t007() = length([1] -% [1, 2])
t008() = length([1, 2] -% [1])
t009() = ([typemin(Int)] -% [1])[1]
