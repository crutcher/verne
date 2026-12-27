# Two methods, one open over a builtin wrapper and a fallback (#2964): a call both apply to compares
# `Tuple{typeof(f), Any}` with `Tuple{typeof(f), AbstractRange{T}} where T`, and `grefute::sub_open` gives
# up on the invariant binder against a closed tuple, so dispatch can't order them (R1580).
# Lifted by: #3007
f(r::AbstractRange{T}) where T = "range"
f(x) = "other"
println(f(3))
println(f(1:3))
