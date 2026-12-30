# A block nested as the last statement of a block on the right side (#3538, layer 5): rc2 splits it again,
# declaring `x` before the innermost last statement, so the method `x` before it is defined first, and the
# assignment then fails on the function's constant.
println(1)
x = begin
    println(2)
    begin
        println(3)
        x() = 1
        5
    end
end
println(x)
