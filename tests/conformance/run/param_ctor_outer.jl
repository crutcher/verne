# `P(1)` calls a parametric struct's wrapper: rc2 runs the outer default constructor
# `(::Type{P})(x::T) where T` (#1703), which lowering makes as `Base._defaultctors` does.
struct P{T}
    x::T
end
println(1)
p = P(1)
println(p)
