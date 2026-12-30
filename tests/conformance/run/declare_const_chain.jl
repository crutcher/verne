# A chain `x = y = …` declares `x` only after the inner assignment, so the `const` runs first (#3538).
println(1)
x = y = (const x = 1; 5)
println(x)
