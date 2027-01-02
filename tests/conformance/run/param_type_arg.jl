# `f(P)` with `f(::Type{P})` (#1503): Julia dispatches it on `Tuple{typeof(f), Type{P}}`. Verne looks the
# argument up as its kind, `UnionAll`, and reads each signature's element there by hand: `Type{P}` itself
# matches.
struct P{T}
    x::T
end
f(::Type{P}) = 7
println(1)
println(f(P))
