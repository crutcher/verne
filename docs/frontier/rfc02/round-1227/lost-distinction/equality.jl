# Pass the two values through mutable storage. The caller should not be
# able to substitute constants for these two loads during inference.
include("variables.jl")
@noinline function observe(xs::Vector{Any})
    x, y = xs[1], xs[2]
    (typeof(x), typeof(y), x === y, (x, x) === (x, y),
     getfield(x, :var) === getfield(y, :var),
     getproperty(x, :var) === getproperty(y, :var),
     samevar(x, x), samevar(x, y))
end

const pair = Any[A, B]
const shared = Any[A, A]
let w = Base.get_world_counter()
    @assert Base.tls_world_age() == w
    @assert !Core.has_free_typevars(A) && !Core.has_free_typevars(B)
    for (f, types) in ((samevar, (UnionAll, UnionAll)), (getfield, (UnionAll, Symbol)),
                       (getproperty, (UnionAll, Symbol)))
        e = Base.infer_effects(f, types)
        @assert Core.Compiler.is_consistent(e)
        println(f, types, " inferred consistent")
    end
    @assert observe(pair) === (UnionAll, UnionAll, true, true, false, false, true, false)
    @assert observe(shared) === (UnionAll, UnionAll, true, true, true, true, true, true)
    @assert Base.tls_world_age() == Base.get_world_counter() == w
    println("Egal inputs, unequal results at world ", w)
end
