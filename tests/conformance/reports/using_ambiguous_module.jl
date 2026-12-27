# Two modules a user module uses export different bindings of one name (#2354, layer 2): the error names
# the module that reads it.
module A
export p
p = 1
end
module B
export p
p = 2
end
module C
using ..A, ..B
println(p)
end
