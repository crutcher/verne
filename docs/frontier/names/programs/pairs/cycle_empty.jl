# There is no definition in this cycle.
module A
export vx
module B
using ..A
export vx
end
using .B
end
println(isdefined(A, :vx))
