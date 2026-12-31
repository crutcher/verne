# rc2 declares `x` before the last statement of a block on the right side, so the `const` before it runs
# first, and the assignment then fails on the constant (#3538, napes's note on #3696).
println(1)
x = (const x = 1; 5)
println(x)
