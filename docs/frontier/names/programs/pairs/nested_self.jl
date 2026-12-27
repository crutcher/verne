# Two children can have the same spelling and different identities.
module A
module X end
end
module B
module X end
end
module C
using ..A.X, ..B.X
end
println(isdefined(C, :X))
