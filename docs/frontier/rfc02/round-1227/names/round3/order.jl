# Two providers and one consumer per run. Only the order of using changes.
module A; export t; const t = Tuple{T,T} where T; end
module B; export t; const t = Tuple{T,T} where T; end
module AB; using ..A, ..B; end
module BA; using ..B, ..A; end

@noinline value(m) = Base.inferencebarrier(getglobal(m, :t))
binder(m) = getfield(value(m), :var)
@assert value(A) === value(B)
println("Distinct binders ", binder(A) !== binder(B))
println("Uses A's binder in AB and BA ", (binder(AB) === binder(A), binder(BA) === binder(A)))
println("Uses B's binder in AB and BA ", (binder(AB) === binder(B), binder(BA) === binder(B)))
@assert binder(A) !== binder(B)
@assert binder(AB) === binder(B) && binder(BA) === binder(A)
