# A selected name may only be renamed within its kind (#3054).
module A
x = 1
end
using .A: x as @other
println(1)
