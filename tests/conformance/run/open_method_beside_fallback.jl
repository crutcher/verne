# Two methods, one open over a builtin wrapper and a fallback (#2964): a call both apply to compares
# `Tuple{typeof(f), Any}` with `Tuple{typeof(f), AbstractRange{T}} where T`; `grefute::sub_open` answers
# yes pair by pair where the invariant binder stops the search (`split_open`, #3007).
f(r::AbstractRange{T}) where T = "range"
f(x) = "other"
println(f(3))
println(f(1:3))
