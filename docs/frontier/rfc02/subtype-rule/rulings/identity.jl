# Keep this expression in a compiled function. Inlining its branches by hand
# would test the two field reads but miss the choice between the constants.
const A = Tuple{T,T} where T
const B = Tuple{T,T} where T
const AV = A.var
branch(p::Bool) = (p ? A : B).var === AV
from_a(::A) = :a
from_b(::B) = :b
println("3173  ", only(ARGS),
        "  inclusion=", (A <: B, B <: A), "  identity=", (A === B, A.var === B.var),
        "  branch=", (branch(true), branch(false)),
        "  calls=", (from_a((1,2)), from_b((1,2))))
