# Each using contributes a copy even when lookup fails.
module A
export vx
const vx = 7
end
module B
export vx
const vx = 8
end
module C
using ..A, ..B
end
println(count(==(:vx), names(C; usings=true)))
