# A destructured parameter (#2079) of a call method named as its callee is a syntax error from lowering,
# after what runs before.
println(1)
struct C end
(q::C)((q, b)) = b
