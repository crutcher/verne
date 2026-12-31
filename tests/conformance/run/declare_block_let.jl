# A `let` as the last statement of a block on the right side (#3538, layer 5): rc2 runs the block's
# statements before it, then the `let`'s first binding, then declares `x`; the method `x` that binding
# defines comes first, and the assignment then fails on the function's constant.
println(1)
x = (println(2); let a = (x() = 1; 5); a + 1 end)
println(x)
