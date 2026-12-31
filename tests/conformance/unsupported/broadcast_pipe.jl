# An operator call broadcasts. The dotted name is not a global (#2706).
# Lifted by: #2093
println((1, 2) .|> abs)
