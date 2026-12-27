# A method on a bare builtin wrapper (#2355): `Tuple{typeof(f), AbstractRange}` defines (#2981), but
# dispatch's verdict on a signature with a `UnionAll` element gives up (`grefute::sub_closed`).
# Lifted by: #3006
f(x::AbstractRange) = "range"
f(x) = "other"
println(f(1:3), " ", f(4))
