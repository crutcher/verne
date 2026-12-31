# Each alias is checked in its turn (#3054).
module A
x = 1
y = 2
end
using .A: x as a, y as @b
println(a)
