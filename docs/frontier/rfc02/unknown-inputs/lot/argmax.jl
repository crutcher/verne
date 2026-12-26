# Include both directions of the comparison and a tie after a new maximum.
t001() = argmax(Int[])
t002() = argmax([-1])
t003() = argmax([4, 3])
t004() = argmax([1, 2, 2, -1, 5])
t005() = argmax([typemin(Int), typemax(Int), typemax(Int)])
# Include the failure arm of the array reader.
t006() = Int[][1]
