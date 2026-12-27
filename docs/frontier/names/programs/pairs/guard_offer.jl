# A guard in one provider does not hide a value in another.
module A
export vx
end
module B
export vx
const vx = 7
end
using .A, .B
println(vx)
