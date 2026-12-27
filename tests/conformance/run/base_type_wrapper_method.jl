# A method on a bare builtin wrapper (#2355): `Tuple{typeof(f), AbstractRange}` is decided element by
# element (#3006), so `f(4)` takes the fallback; `f(1:3)`, which both apply to, is ordered by
# specificity, which asks `sub_open` both ways: `Tuple{typeof(f), Any}` below the signature is a no from
# the closed left side's split, and the signature below `Tuple{typeof(f), Any}` a yes, pair by pair (#3007).
f(x::AbstractRange) = "range"
f(x) = "other"
println(f(1:3), " ", f(4))
