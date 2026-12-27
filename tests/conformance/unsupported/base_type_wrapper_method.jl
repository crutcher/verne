# A method on a bare builtin wrapper (#2355): `Tuple{typeof(f), AbstractRange}` defines (#2981) and is
# decided element by element (#3006), so `f(4)` takes the fallback; but `f(1:3)`, which both apply to,
# asks `sub_open` whether `Tuple{typeof(f), AbstractRange}` is below `Tuple{typeof(f), Any}`, and it
# gives up (R1580).
# Lifted by: #3007
f(x::AbstractRange) = "range"
f(x) = "other"
println(f(1:3), " ", f(4))
