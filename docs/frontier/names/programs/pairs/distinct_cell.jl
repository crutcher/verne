# Equal values in two global cells still conflict.
module A
export vx
vx = 7
end
module B
export vx
vx = 7
end
using .A, .B
println(vx)
