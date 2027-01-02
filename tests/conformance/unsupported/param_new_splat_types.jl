# `new` given its type parameters through a splat: Julia makes a `P{Int64, String}`.
# Lifted by: #1237
struct P{A, B}
    a
    b
    P(t::Tuple) = new{typeof.(t)...}(t...)
end
println(P((1, "")))
