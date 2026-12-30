# `global y = v` at the top (#3538, layer 5): rc2 declares `y` weakly and advances the world before `v`
# runs, so `v`'s read of `y` finds Main's own binding, declared but unassigned, not the one `using .M`
# brought; the strong declaration comes just before the assignment.
module M
export y
y = 1
end
using .M
println(y)
global y = (println(2); println(y); 3)
println(y)
