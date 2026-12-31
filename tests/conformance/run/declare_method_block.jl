# rc2 declares `x` before a `begin` block's last statement, so the method `x` is defined first, and the
# assignment then fails on the function's constant (#3538).
println(1)
x = begin
    x() = 1
    5
end
println(x)
