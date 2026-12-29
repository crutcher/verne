# A supplied argument keeps its value when a positional default reassigns its name (#3034).
f(x, y=(x=2), z=0) = x
println(f(1))
# The next default still sees the change. The call forwards (1, 5, 10).
h(x, y = (x = 10; 5), z = x) = (x, y, z)
println(h(1), h(1, 2))
