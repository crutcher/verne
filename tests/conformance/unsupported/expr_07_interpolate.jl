# Interpolation inserts the current value and leaves a bare name alone.
# Lifted by: #1447
x = 3
q = :(x + $x)
x = 7
println(q)
