# A method on a bare builtin wrapper (#2355): `Tuple{typeof(f), AbstractRange}` needs the wrapper rule to
# keep the wrapper as a parameter, which `gsettle` declines (bare `Unsupported`).
# Lifted by: #2981
f(x::AbstractRange) = "range"
f(x) = "other"
println(f(1:3), " ", f(4))
