# `P{Int}(1)` calls an instance of a parametric struct: rc2 runs the inner default constructor
# `(::Type{P{T}})(x) where T` (#1703), which lowering makes as `Base._defaultctors` does, dispatched by
# the type value against `Type{P{T}}`.
struct P{T}
    x::T
end
println(1)
p = P{Int}(1)
println(p)
