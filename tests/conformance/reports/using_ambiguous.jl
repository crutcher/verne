# Two modules Main uses export different bindings of one name (#2354, layer 2): reading it is rc1's
# `UndefVarError` with the ambiguity hint.
module A
export p
p = 1
end
module B
export p
p = 2
end
using .A, .B
println(p)
