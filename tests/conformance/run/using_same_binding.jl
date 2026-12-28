# A name a used module exports as Base's own value is one binding with Base's (rc1's `eq_bindings`), not
# an ambiguity (#2845, layer 2): Verne used to call it ambiguous.
module M
const first = Base.first
export first
end
using .M
println(first((1, 2)))
println(first === Base.first)
